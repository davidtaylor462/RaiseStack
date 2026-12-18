import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { callTool, MODELS } from "./client";
import { CapitalCommentarySchema, type RedFlag } from "./schemas";
import { CAPITAL_SYSTEM, capitalUser } from "./prompts/capital";
import { buildCandidates, type Profile } from "@/lib/finance/capital";
import { createAdminClient } from "@/lib/supabase/admin";

export const DEFAULT_FOUNDER_OWNERSHIP = 80;

/** Builds the modeling profile from the latest snapshot; null when core inputs are missing. */
export function toProfile(
  snap: Record<string, number | string | null> | null,
  company: { stage: string | null; founder_ownership_pct: number | null },
): Profile | null {
  const n = (v: unknown) => (v == null ? null : Number(v));
  const burn = n(snap?.monthly_burn);
  if (!snap || burn == null || burn <= 0) return null;
  const mrr = n(snap.mrr) ?? ((n(snap.arr) ?? 0) / 12);
  return {
    mrr, arr: n(snap.arr) ?? mrr * 12, grossMarginPct: n(snap.gross_margin_pct), momGrowthPct: n(snap.mom_growth_pct),
    monthlyBurn: burn, cash: n(snap.cash_balance) ?? 0, nrr: n(snap.nrr), stage: company.stage,
    founderOwnershipPct: company.founder_ownership_pct ?? DEFAULT_FOUNDER_OWNERSHIP,
  };
}

export async function recommendCapitalStack(supabase: SupabaseClient, companyId: string) {
  const { data: company } = await supabase.from("companies").select("id, stage, founder_ownership_pct").eq("id", companyId).single();
  const { data: snap } = await supabase.from("financial_snapshots").select("*").eq("company_id", companyId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data: report } = await supabase.from("underwriting_reports").select("id, readiness_score, red_flags_json").eq("company_id", companyId).order("version", { ascending: false }).limit(1).maybeSingle();
  if (!company) throw new Error("Company not found");
  if (!report) throw new Error("NO_REPORT");
  const profile = toProfile(snap, company);
  if (!profile) throw new Error("NO_METRICS");

  const { need, candidates, recommended, eligibility } = buildCandidates(profile);
  const slim = candidates.map((c) => ({ key: c.key, label: c.label, score: c.score, covers_24_month_need: c.coversNeed, input: c.input,
    result: { ...c.result, series: undefined } }));

  const commentary = await callTool({
    model: MODELS.deep, system: CAPITAL_SYSTEM, schema: CapitalCommentarySchema,
    toolName: "record_capital_commentary", toolDescription: "Record the capital stack commentary.",
    user: capitalUser({
      profile, eligibility, need, candidates: slim, recommendedKey: recommended.key, readiness: report.readiness_score,
      topFlags: (report.red_flags_json as RedFlag[]).slice(0, 5).map((f) => f.issue),
    }),
    maxTokens: 4000,
  });

  const rec = { generated_at: new Date().toISOString(), need, recommended_key: recommended.key,
    candidates: candidates.map((c) => ({ key: c.key, label: c.label, input: c.input, score: c.score })), commentary };
  const { error } = await createAdminClient().from("underwriting_reports").update({ capital_stack_rec_json: rec }).eq("id", report.id);
  if (error) throw error;
  return rec;
}
