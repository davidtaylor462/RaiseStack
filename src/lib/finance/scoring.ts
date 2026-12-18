import {
  GROSS_MARGIN_FLOOR, MOM_GROWTH_TARGET, RUNWAY, UNIT_ECON, SCORE_WEIGHTS, classifyModel,
} from "@/lib/heuristics/benchmarks";
import { DEALBREAKERS } from "@/lib/heuristics/dealbreakers";
import type { Metrics, RedFlag, ScoreBreakdown } from "@/lib/ai/schemas";
import type { Inconsistency } from "./consistency";

export interface ScoringInput {
  metrics: Metrics & { runway_months: number | null };
  inconsistencies: Inconsistency[];
  businessModel: string | null;
  stage: string | null;
  docs: { deck: boolean; financials: boolean; cap_table: boolean; manualMetrics: boolean };
  customerConcentrationPct: number | null;
  founderOwnershipPct: number | null;
}

const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
const CORE = ["mrr", "gross_margin_pct", "monthly_burn", "cash_balance"] as const;

export function scoreDeterministic(i: ScoringInput) {
  const m = i.metrics;
  const flags: RedFlag[] = [];
  const add = (f: RedFlag) => flags.push(f);
  const floor = GROSS_MARGIN_FLOOR[classifyModel(i.businessModel)];

  // ---- Financials
  let fin = 100;
  for (const k of CORE) {
    if (m[k] == null) {
      fin -= 8;
      add({ id: `missing-${k}`, severity: "medium", category: "financials",
        issue: `${k} is missing; investors cannot underwrite without it.`, fix: `Add ${k} to your financial model or the manual metrics form.` });
    }
  }
  if (m.gross_margin_pct != null && m.gross_margin_pct < floor) {
    const gap = floor - m.gross_margin_pct;
    fin -= Math.min(30, gap);
    add({ id: "gross-margin-floor", severity: gap > 15 ? "high" : "medium", category: "financials",
      issue: `Gross margin is ${m.gross_margin_pct}% against a ~${floor}% expectation for your model; investors may re-rate the business.`,
      fix: "Audit COGS composition and identify labor or infrastructure costs you can automate or reprice." });
  }
  if (m.runway_months != null) {
    if (m.runway_months < RUNWAY.criticalMonths) {
      fin -= 35;
      add({ id: "runway-critical", severity: "critical", category: "financials",
        issue: `Runway is ${m.runway_months} months. Fundraising typically takes 4-6 months, so you would negotiate from weakness.`,
        fix: "Cut burn or secure a non-dilutive bridge before opening a priced round." });
    } else if (m.runway_months < RUNWAY.minToRaiseMonths) {
      fin -= 15;
      add({ id: "runway-short", severity: "high", category: "financials",
        issue: `Runway is ${m.runway_months} months, below the ${RUNWAY.minToRaiseMonths}-month comfort level to start a raise.`,
        fix: "Extend runway or begin the process immediately with a firm timeline." });
    }
  }
  for (const x of i.inconsistencies) {
    fin -= 8;
    add({ id: `inconsistent-${x.metric}`, severity: "high", category: "financials",
      issue: `Inconsistent ${x.metric}: ${x.note}`, fix: "Reconcile the deck and the financial model before any investor sees both." });
  }

  // ---- Traction
  let tr = 60;
  const target = MOM_GROWTH_TARGET[i.stage ?? ""] ?? 10;
  if (m.mrr == null) { tr = 20; }
  else {
    tr += m.mrr > 0 ? 10 : -20;
    if (m.mom_growth_pct == null) {
      tr = Math.min(tr, 50);
      add({ id: "missing-growth", severity: "medium", category: "traction",
        issue: "MoM growth is not shown; growth is the first thing a seed investor checks.", fix: "Provide at least 6 months of monthly revenue history." });
    } else {
      tr += Math.max(-30, Math.min(30, (m.mom_growth_pct - target) * 3));
      if (m.mom_growth_pct < target)
        add({ id: "growth-below-target", severity: "medium", category: "traction",
          issue: `MoM growth of ${m.mom_growth_pct}% is below the ~${target}% expected at ${i.stage ?? "your stage"}.`, fix: "Lead with cohort retention and pipeline evidence, or explain the growth inflection." });
    }
  }
  if (m.ltv != null && m.cac != null && m.cac > 0 && m.ltv / m.cac < UNIT_ECON.minLtvCac) {
    tr -= 10;
    add({ id: "ltv-cac", severity: "high", category: "traction",
      issue: `LTV:CAC is ${(m.ltv / m.cac).toFixed(1)}x, under the ${UNIT_ECON.minLtvCac}x investors look for.`, fix: "Show payback by channel and the path to improving it." });
  }
  if (m.payback_months != null && m.payback_months > UNIT_ECON.maxPaybackMonths) {
    tr -= 8;
    add({ id: "payback", severity: "medium", category: "traction",
      issue: `CAC payback is ${m.payback_months} months (>${UNIT_ECON.maxPaybackMonths}).`, fix: "Tighten acquisition spend or raise ACV." });
  }
  if (m.nrr != null && m.nrr < UNIT_ECON.minNrr) {
    tr -= 8;
    add({ id: "nrr", severity: "medium", category: "traction",
      issue: `NRR is ${m.nrr}%; the base is shrinking before new sales.`, fix: "Diagnose churn and downgrade drivers by cohort." });
  }
  if (i.customerConcentrationPct != null && i.customerConcentrationPct > DEALBREAKERS.maxCustomerConcentrationPct) {
    tr -= 15;
    add({ id: "concentration", severity: "critical", category: "traction",
      issue: `One customer is ${i.customerConcentrationPct}% of revenue (dealbreaker threshold ${DEALBREAKERS.maxCustomerConcentrationPct}%).`, fix: "Show contract terms and a diversification plan." });
  }

  // ---- Data room
  const d = i.docs;
  let dr = (d.deck ? 35 : 0) + (d.financials ? 40 : d.manualMetrics ? 25 : 0) + (d.cap_table ? 25 : 0);
  if (!d.deck) add({ id: "no-deck", severity: "high", category: "data_room", issue: "No pitch deck uploaded.", fix: "Upload your current deck (PDF)." });
  if (!d.financials) add({ id: "no-financials", severity: d.manualMetrics ? "medium" : "critical", category: "data_room",
    issue: d.manualMetrics ? "Metrics are self-reported with no supporting model." : "No financial model or P&L.", fix: "Upload a monthly P&L or financial model (CSV/XLSX)." });
  if (!d.cap_table) add({ id: "no-cap-table", severity: "medium", category: "data_room", issue: "No cap table summary.", fix: "Upload a cap table summary; messy or missing cap tables stall diligence." });
  if (i.founderOwnershipPct != null && i.founderOwnershipPct < DEALBREAKERS.minFounderOwnershipPct) {
    dr -= 10;
    add({ id: "founder-ownership", severity: "high", category: "data_room",
      issue: `Founders own ${i.founderOwnershipPct}%, under the ${DEALBREAKERS.minFounderOwnershipPct}% investors prefer pre-Series A.`, fix: "Be ready to explain the dilution history and refresh/option-pool plans." });
  }

  return { financials: clamp(fin), traction: clamp(tr), data_room: clamp(dr), flags };
}

export function combine(s: { financials: number; traction: number; data_room: number }, narrative: number) {
  const b: ScoreBreakdown = { narrative: clamp(narrative), financials: s.financials, traction: s.traction, data_room: s.data_room };
  const w = SCORE_WEIGHTS;
  const total = clamp(b.narrative * w.narrative + b.financials * w.financials + b.traction * w.traction + b.data_room * w.data_room);
  return { total, breakdown: b };
}
