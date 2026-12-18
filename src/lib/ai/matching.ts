import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { callTool, MODELS } from "./client";
import { MatchRerankSchema } from "./schemas";
import { MATCH_SYSTEM, matchUser } from "./prompts/matching";
import { buildCandidates } from "@/lib/finance/capital";
import { toProfile } from "./capital";
import { askByType, shortlist, type ProviderRow } from "@/lib/matching/structured";
import { createAdminClient } from "@/lib/supabase/admin";

const toRow = (r: Record<string, unknown>): ProviderRow => ({
  id: r.id as string, firm_name: r.firm_name as string, type: r.type as ProviderRow["type"],
  min_check: Number(r.min_check), max_check: Number(r.max_check),
  stages_json: r.stages_json as string[], sectors_json: r.sectors_json as string[], geographies_json: r.geographies_json as string[],
  thesis_summary: r.thesis_summary as string, portfolio_summary: (r.portfolio_summary as string) ?? null,
  is_network_verified: !!r.is_network_verified, is_demo: !!r.is_demo,
});

export const PROVIDER_PUBLIC_COLUMNS =
  "id, firm_name, type, min_check, max_check, stages_json, sectors_json, geographies_json, thesis_summary, is_network_verified, is_demo";

export async function generateMatches(supabase: SupabaseClient, companyId: string) {
  const admin = createAdminClient();
  const { data: company } = await supabase.from("companies")
    .select("id, name, stage, sector, business_model, hq_country, readiness_score, founder_ownership_pct").eq("id", companyId).single();
  const { data: snap } = await supabase.from("financial_snapshots").select("*").eq("company_id", companyId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data: report } = await supabase.from("underwriting_reports").select("ic_memo_markdown").eq("company_id", companyId).order("version", { ascending: false }).limit(1).maybeSingle();
  if (!company) throw new Error("Company not found");
  if (!report) throw new Error("NO_REPORT");
  const profile = toProfile(snap, company);
  if (!profile) throw new Error("NO_METRICS");

  const { data: provRows } = await admin.from("capital_providers").select("*");
  const providers = (provRows ?? []).map(toRow);
  const { candidates } = buildCandidates(profile);
  const top = shortlist(providers, company, askByType(candidates));

  let reranked = new Map<string, { thesis_fit: number; rationale: string }>();
  if (top.length) {
    const out = await callTool({
      model: MODELS.fast, system: MATCH_SYSTEM, schema: MatchRerankSchema,
      toolName: "record_matches", toolDescription: "Record thesis fit and a one-sentence rationale per provider.",
      user: matchUser({
        company: { name: company.name, sector: company.sector, stage: company.stage, business_model: company.business_model, hq_country: company.hq_country,
          arr: profile.arr, mom_growth_pct: profile.momGrowthPct, gross_margin_pct: profile.grossMarginPct, readiness: company.readiness_score },
        providers: top.map(({ p, s }) => ({ provider_id: p.id, firm: p.firm_name, type: p.type, check_range: [p.min_check, p.max_check],
          thesis: p.thesis_summary, portfolio_summary: p.portfolio_summary, our_ask: s.ask })),
        memoExcerpt: report.ic_memo_markdown.slice(0, 3500),
      }),
      maxTokens: 3000,
    });
    const ids = new Set(top.map((t) => t.p.id));
    reranked = new Map(out.matches.filter((m) => ids.has(m.provider_id)).map((m) => [m.provider_id, m]));
  }

  const { data: existing } = await admin.from("matches").select("id, provider_id, status").eq("company_id", companyId);
  const byProvider = new Map((existing ?? []).map((m) => [m.provider_id as string, m]));
  const keep = new Set(top.map((t) => t.p.id));

  // Drop stale suggestions; never touch matches already in the intro workflow.
  const stale = (existing ?? []).filter((m) => m.status === "suggested" && !keep.has(m.provider_id)).map((m) => m.id);
  if (stale.length) await admin.from("matches").delete().in("id", stale);

  const rows = top.flatMap(({ p, s }) => {
    if (byProvider.get(p.id) && byProvider.get(p.id)!.status !== "suggested") return [];
    const r = reranked.get(p.id);
    const fit = Math.round(0.5 * s.score + 0.5 * (r?.thesis_fit ?? s.score));
    return [{ company_id: companyId, provider_id: p.id, structured_score: s.score, fit_score: fit,
      rationale: r?.rationale ?? `Fits on stage, sector and check size (${p.firm_name}).`, status: "suggested" as const, scored_at: new Date().toISOString() }];
  });
  if (rows.length) {
    const { error } = await admin.from("matches").upsert(rows, { onConflict: "company_id,provider_id" });
    if (error) throw error;
  }
  return { count: rows.length };
}
