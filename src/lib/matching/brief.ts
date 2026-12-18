import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Frozen, investor-safe deal brief. Deliberately excludes the founder-only red-flag report. */
export async function buildBrief(admin: SupabaseClient, companyId: string, match: { fit_score: number | null; rationale: string | null }) {
  const { data: c } = await admin.from("companies").select("name, website, sector, business_model, stage, hq_country, readiness_score").eq("id", companyId).single();
  const { data: snap } = await admin.from("financial_snapshots").select("*").eq("company_id", companyId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data: r } = await admin.from("underwriting_reports").select("readiness_score, score_breakdown_json, ic_memo_markdown, capital_stack_rec_json, version")
    .eq("company_id", companyId).order("version", { ascending: false }).limit(1).maybeSingle();
  if (!c || !r) throw new Error("Company has no underwriting report");

  const rec = r.capital_stack_rec_json as { recommended_key?: string; commentary?: { headline?: string }; candidates?: { key: string; input: Record<string, number> }[] } | null;
  const chosen = rec?.candidates?.find((x) => x.key === rec.recommended_key)?.input;
  const keys = ["arr", "mrr", "mom_growth_pct", "gross_margin_pct", "monthly_burn", "cash_balance", "runway_months", "cac", "ltv", "nrr"] as const;

  return {
    generated_at: new Date().toISOString(), report_version: r.version,
    company: c, readiness: { score: r.readiness_score, breakdown: r.score_breakdown_json },
    metrics: Object.fromEntries(keys.map((k) => [k, snap?.[k] != null ? Number(snap[k]) : null])),
    capital_ask: chosen ? { summary: rec?.commentary?.headline ?? null, equity: chosen.equityAmount, rbf: chosen.rbfAmount, debt: chosen.debtAmount } : null,
    ic_memo_markdown: r.ic_memo_markdown,
    match: { fit_score: match.fit_score, rationale: match.rationale },
  };
}
