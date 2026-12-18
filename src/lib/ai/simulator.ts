import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { callTool, MODELS } from "./client";
import { DebriefSchema, type RedFlag } from "./schemas";
import { DEBRIEF_SYSTEM, type Persona, type SimulatorContext } from "./prompts/simulator";
import { createAdminClient } from "@/lib/supabase/admin";
import { PROVIDER_PUBLIC_COLUMNS } from "./matching";

export const SIM_LIMITS = { maxUserTurns: 40, maxMessageChars: 4000, maxSessionsPerDay: 10, historyMessages: 40 };

export interface SessionRow {
  id: string; company_id: string; provider_id: string | null; report_id: string | null;
  persona: Persona; ended_at: string | null;
}

const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 } as const;

/** Grounding for the simulated investor. `supabase` is the founder's RLS-bound client. */
export async function loadSimulatorContext(supabase: SupabaseClient, s: SessionRow): Promise<SimulatorContext> {
  const { data: company } = await supabase.from("companies")
    .select("name, sector, business_model, stage, hq_country, readiness_score").eq("id", s.company_id).single();

  let rq = supabase.from("underwriting_reports")
    .select("readiness_score, score_breakdown_json, ic_memo_markdown, red_flags_json, capital_stack_rec_json");
  rq = s.report_id ? rq.eq("id", s.report_id) : rq.eq("company_id", s.company_id).order("version", { ascending: false }).limit(1);
  const { data: report } = await rq.maybeSingle();
  if (!report) throw new Error("NO_REPORT");

  const { data: snap } = await supabase.from("financial_snapshots").select("*")
    .eq("company_id", s.company_id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const keys = ["arr", "mrr", "mom_growth_pct", "gross_margin_pct", "monthly_burn", "cash_balance", "runway_months", "cac", "ltv", "nrr"] as const;

  let provider: SimulatorContext["provider"] = null;
  if (s.provider_id) {
    // Public columns only: the simulated investor never learns real contact details.
    const { data: p } = await createAdminClient().from("capital_providers").select(PROVIDER_PUBLIC_COLUMNS).eq("id", s.provider_id).maybeSingle();
    if (p) provider = { firm_name: p.firm_name, type: p.type, thesis_summary: p.thesis_summary, min_check: Number(p.min_check), max_check: Number(p.max_check) };
  }

  const flags = (report.red_flags_json as RedFlag[])
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]).slice(0, 12)
    .map((f) => ({ severity: f.severity, category: f.category, issue: f.issue }));
  const rec = report.capital_stack_rec_json as { commentary?: { headline?: string } } | null;

  return {
    persona: s.persona, company,
    metrics: Object.fromEntries(keys.map((k) => [k, snap?.[k] != null ? Number(snap[k]) : null])),
    readiness: { score: report.readiness_score, breakdown: report.score_breakdown_json },
    redFlags: flags, memoExcerpt: report.ic_memo_markdown.slice(0, 6000),
    capitalHeadline: rec?.commentary?.headline ?? null, provider,
  };
}

/** Ends the session and stores an Opus debrief of the transcript. */
export async function endSession(supabase: SupabaseClient, s: SessionRow) {
  const admin = createAdminClient();
  const { data: msgs } = await supabase.from("simulator_messages").select("role, content").eq("session_id", s.id).order("seq");
  const userTurns = (msgs ?? []).filter((m) => m.role === "user").length;
  if (userTurns < 2) throw new Error("TOO_SHORT");

  const ctx = await loadSimulatorContext(supabase, s);
  const transcript = (msgs ?? []).map((m) => `${m.role === "user" ? "FOUNDER" : "INVESTOR"}: ${m.content}`).join("\n\n");
  const debrief = await callTool({
    model: MODELS.deep, system: DEBRIEF_SYSTEM, schema: DebriefSchema,
    toolName: "record_debrief", toolDescription: "Record the meeting debrief.",
    user: `<company_facts>${JSON.stringify({ company: ctx.company, metrics: ctx.metrics, readiness: ctx.readiness, known_weak_spots: ctx.redFlags })}</company_facts>
<document type="transcript">
${transcript.slice(0, 40_000)}
</document>
Write the debrief by calling record_debrief.`,
    maxTokens: 4000,
  });
  const { error } = await admin.from("simulator_sessions").update({ summary_json: debrief, ended_at: new Date().toISOString() }).eq("id", s.id);
  if (error) throw error;
  return debrief;
}
