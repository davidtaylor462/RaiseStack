// Deterministic capital-stack math. Pure and isomorphic: runs on the server (recommendations)
// and in the browser (sliders). Claude only comments on these outputs.
import { NON_DILUTIVE } from "@/lib/heuristics/nondilutive";
import {
  DEBT_DEFAULTS, RBF_DEFAULTS, EQUITY_COST_PCT, TARGET_RUNWAY_MONTHS, TYPICAL_TERMS, DEFAULT_TERMS,
} from "@/lib/heuristics/capital";

export const HORIZON = 36;

export interface Profile {
  mrr: number; arr: number | null; grossMarginPct: number | null; momGrowthPct: number | null;
  monthlyBurn: number; cash: number; nrr: number | null; stage: string | null; founderOwnershipPct: number;
}

export interface ScenarioInput {
  equityAmount: number; instrument: "priced" | "safe"; valuation: number; // pre-money (priced) or post-money cap (safe)
  rbfAmount: number; rbfMultiple: number; rbfRevSharePct: number;
  debtAmount: number; debtRatePct: number; debtTermMonths: number; debtWarrantPct: number;
}

export interface ScenarioResult {
  netProceeds: number; equityDilutionPct: number; warrantDilutionPct: number; founderOwnershipAfter: number;
  runwayMonths: number; runwayCapped: boolean; baselineRunwayMonths: number;
  series: { month: number; baseline: number; scenario: number }[];
  rbfAprPct: number | null; debtAprPct: number | null; blendedCostPct: number | null;
  totalRepayment: number; rbfMonthsToRepay: number | null; peakMonthlyServicing: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const pos = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);

export const emptyScenario = (terms: { instrument: "priced" | "safe"; valuation: number }): ScenarioInput => ({
  equityAmount: 0, instrument: terms.instrument, valuation: terms.valuation,
  rbfAmount: 0, rbfMultiple: RBF_DEFAULTS.multiple, rbfRevSharePct: RBF_DEFAULTS.revSharePct,
  debtAmount: 0, debtRatePct: DEBT_DEFAULTS.ratePct, debtTermMonths: DEBT_DEFAULTS.termMonths, debtWarrantPct: DEBT_DEFAULTS.warrantCoveragePct,
});

export const termsForStage = (stage: string | null) => (stage && TYPICAL_TERMS[stage]) || DEFAULT_TERMS;

const monthlyGrowth = (p: Profile) => clamp(p.momGrowthPct ?? 0, 0, 5) / 100; // conservative cap

function rbfPayments(p: Profile, s: ScenarioInput, months: number): number[] {
  const out: number[] = [];
  const cap = pos(s.rbfAmount) * Math.max(1, s.rbfMultiple);
  const share = clamp(s.rbfRevSharePct, 0, 100) / 100;
  if (cap === 0 || share === 0) return Array(months).fill(0);
  let paid = 0;
  for (let t = 1; t <= months; t++) {
    const pay = Math.min(cap - paid, share * p.mrr * (1 + monthlyGrowth(p)) ** t);
    paid += pay; out.push(pay);
  }
  return out;
}

function debtPayments(s: ScenarioInput): number[] {
  const amt = pos(s.debtAmount), term = Math.max(1, Math.round(s.debtTermMonths));
  if (amt === 0) return [];
  const io = term > 12 ? 6 : 0, n = term - io, r = clamp(s.debtRatePct, 0, 100) / 100 / 12;
  const amort = r === 0 ? amt / n : (amt * r) / (1 - (1 + r) ** -n);
  return Array.from({ length: term }, (_, i) => (i < io ? amt * r : amort));
}

/** Annualized cost: solves received = sum(pay_t / (1+i)^t) for monthly i by bisection. */
function annualizedCost(received: number, pays: number[]): number | null {
  if (received <= 0 || pays.reduce((a, b) => a + b, 0) <= received) return null;
  const f = (i: number) => pays.reduce((acc, p, k) => acc + p / (1 + i) ** (k + 1), 0) - received;
  let lo = 0, hi = 1;
  for (let k = 0; k < 80; k++) { const mid = (lo + hi) / 2; if (f(mid) > 0) lo = mid; else hi = mid; }
  return ((1 + lo) ** 12 - 1) * 100;
}

function simulate(p: Profile, s: ScenarioInput | null, rbf: number[], debt: number[], upfront: number) {
  let cash = p.cash + upfront;
  let runway = HORIZON, capped = true, peak = 0;
  const series = [{ month: 0, cash }];
  for (let t = 1; t <= HORIZON; t++) {
    const service = (rbf[t - 1] ?? 0) + (debt[t - 1] ?? 0);
    peak = Math.max(peak, service);
    cash -= p.monthlyBurn + service;
    series.push({ month: t, cash });
    if (cash < 0 && capped) { runway = t - 1; capped = false; }
  }
  return { series, runway, capped, peak };
}

export function evaluate(p: Profile, s: ScenarioInput): ScenarioResult {
  const equity = pos(s.equityAmount), rbfAmt = pos(s.rbfAmount), debtAmt = pos(s.debtAmount);
  const feePct = DEBT_DEFAULTS.feePct / 100;

  const post = s.instrument === "priced" ? s.valuation + equity : s.valuation;
  const equityDil = equity > 0 && post > 0 ? clamp(equity / post, 0, 0.9) : 0;
  const warrantDil = debtAmt > 0 && post > 0 ? clamp((debtAmt * clamp(s.debtWarrantPct, 0, 100)) / 100 / post, 0, 0.5) : 0;
  const founderAfter = p.founderOwnershipPct * (1 - equityDil) * (1 - warrantDil);

  const rbf = rbfPayments(p, s, HORIZON), debt = debtPayments(s);
  const netProceeds = equity + rbfAmt + debtAmt * (1 - feePct);
  const sim = simulate(p, s, rbf, debt, netProceeds);
  const base = simulate(p, null, [], [], 0);

  const rbfLong = rbfPayments(p, s, 120);
  const rbfApr = rbfAmt > 0 ? annualizedCost(rbfAmt, rbfLong) : null;
  const debtApr = debtAmt > 0 ? annualizedCost(debtAmt * (1 - feePct), debt) : null;
  const rbfMonths = rbfAmt > 0 ? (() => { let c = 0, k = 0; const cap = rbfAmt * s.rbfMultiple; for (const x of rbfLong) { c += x; k++; if (c >= cap - 1e-6) return k; } return null; })() : null;

  const total = equity + rbfAmt + debtAmt;
  const weighted = total > 0
    ? (equity * EQUITY_COST_PCT + rbfAmt * (rbfApr ?? 0) + debtAmt * (debtApr ?? 0)) / total
    : null;

  return {
    netProceeds, equityDilutionPct: equityDil * 100, warrantDilutionPct: warrantDil * 100,
    founderOwnershipAfter: founderAfter, runwayMonths: sim.runway, runwayCapped: sim.capped,
    baselineRunwayMonths: base.runway,
    series: sim.series.map((x, i) => ({ month: x.month, scenario: x.cash, baseline: base.series[i].cash })),
    rbfAprPct: rbfApr, debtAprPct: debtApr, blendedCostPct: weighted,
    totalRepayment: rbfLong.reduce((a, b) => a + b, 0) + debt.reduce((a, b) => a + b, 0),
    rbfMonthsToRepay: rbfMonths, peakMonthlyServicing: sim.peak,
  };
}

// ---- Eligibility ------------------------------------------------------------
export interface Eligibility { eligible: boolean; maxAmount: number; reasons: string[] }

export function eligibility(p: Profile, withEquity: boolean) {
  const arr = p.arr ?? p.mrr * 12;
  const runway = p.monthlyBurn > 0 ? p.cash / p.monthlyBurn : Infinity;

  const rbfReasons: string[] = [];
  if (p.mrr < NON_DILUTIVE.rbf.minMrr) rbfReasons.push(`MRR under $${NON_DILUTIVE.rbf.minMrr.toLocaleString()}`);
  if (p.grossMarginPct == null || p.grossMarginPct < NON_DILUTIVE.rbf.minGrossMarginPct) rbfReasons.push(`gross margin under ${NON_DILUTIVE.rbf.minGrossMarginPct}%`);
  const rbf: Eligibility = { eligible: rbfReasons.length === 0, maxAmount: rbfReasons.length ? 0 : p.mrr * NON_DILUTIVE.rbf.maxMrrMultiple, reasons: rbfReasons };

  const vdReasons: string[] = [];
  if (arr < NON_DILUTIVE.ventureDebt.minArr) vdReasons.push(`ARR under $${NON_DILUTIVE.ventureDebt.minArr.toLocaleString()}`);
  if (runway < NON_DILUTIVE.ventureDebt.minRunwayMonths) vdReasons.push(`runway under ${NON_DILUTIVE.ventureDebt.minRunwayMonths} months`);
  if (NON_DILUTIVE.ventureDebt.requiresInstitutionalEquity && !withEquity) vdReasons.push("lenders typically need a recent institutional equity round");
  const debt: Eligibility = { eligible: vdReasons.length === 0, maxAmount: vdReasons.length ? 0 : arr * NON_DILUTIVE.ventureDebt.maxArrFraction, reasons: vdReasons };
  return { rbf, debt };
}

// ---- Optimizer --------------------------------------------------------------
export interface Candidate { key: "equity" | "non_dilutive" | "blended"; label: string; input: ScenarioInput; result: ScenarioResult; score: number; coversNeed: boolean }

export function capitalNeed(p: Profile) {
  return Math.max(0, Math.ceil((p.monthlyBurn * TARGET_RUNWAY_MONTHS - p.cash) / 50_000) * 50_000);
}

function score(p: Profile, r: ScenarioResult): number {
  const runwayPart = clamp(r.runwayMonths / TARGET_RUNWAY_MONTHS, 0, 1) * 50;
  const ownPart = clamp(r.founderOwnershipAfter / p.founderOwnershipPct, 0, 1) * 30;
  const costPart = r.blendedCostPct == null ? 0 : clamp(1 - r.blendedCostPct / 40, 0, 1) * 20;
  return Math.round(runwayPart + ownPart + costPart);
}

export function buildCandidates(p: Profile): { need: number; candidates: Candidate[]; recommended: Candidate; eligibility: ReturnType<typeof eligibility> } {
  const need = capitalNeed(p);
  const terms = termsForStage(p.stage);
  const base = emptyScenario(terms);
  const elig = eligibility(p, true);
  const round = (v: number) => Math.round(v / 10_000) * 10_000;

  const equityOnly: ScenarioInput = { ...base, equityAmount: need };

  const rbfAmt = round(Math.min(elig.rbf.maxAmount, need));
  const nonDil: ScenarioInput = { ...base, rbfAmount: rbfAmt, debtAmount: 0 };

  const rbfShare = round(Math.min(elig.rbf.maxAmount, need * 0.4));
  const equityShare = Math.max(0, need - rbfShare);
  const debtAmt = elig.debt.eligible ? round(Math.min(elig.debt.maxAmount, equityShare * 0.25)) : 0;
  const blended: ScenarioInput = { ...base, rbfAmount: rbfShare, equityAmount: Math.max(0, equityShare - debtAmt), debtAmount: debtAmt };

  const defs: [Candidate["key"], string, ScenarioInput][] = [
    ["equity", "Equity only", equityOnly], ["non_dilutive", "Non-dilutive only", nonDil], ["blended", "Blended", blended],
  ];
  const candidates = defs.map(([key, label, input]) => {
    const result = evaluate(p, input);
    return { key, label, input, result, score: score(p, result), coversNeed: result.runwayMonths >= TARGET_RUNWAY_MONTHS } as Candidate;
  });
  const recommended = [...candidates].sort((a, b) => b.score - a.score)[0];
  return { need, candidates, recommended, eligibility: elig };
}
