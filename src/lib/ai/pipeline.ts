import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { callTool, MODELS } from "./client";
import {
  ExtractionSchema, UnderwritingSchema, METRIC_KEYS, type Extraction, type Metrics, type RedFlag,
} from "./schemas";
import { EXTRACT_SYSTEM, extractUser } from "./prompts/extract";
import { UNDERWRITE_SYSTEM, underwriteUser } from "./prompts/underwrite";
import { parsePdf } from "@/lib/parsing/pdf";
import { parseSpreadsheet } from "@/lib/parsing/spreadsheet";
import { deriveMetrics } from "@/lib/finance/metrics";
import { findInconsistencies } from "@/lib/finance/consistency";
import { scoreDeterministic, combine } from "@/lib/finance/scoring";
import { HEURISTICS_VALIDATED } from "@/lib/heuristics/benchmarks";
import { createAdminClient } from "@/lib/supabase/admin";

const CAPS = { deck: 60_000, financials: 40_000, capTable: 15_000 };
const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 } as const;
const nullMetrics = (): Metrics => Object.fromEntries(METRIC_KEYS.map((k) => [k, null])) as Metrics;

interface Doc { id: string; type: "deck" | "financials" | "cap_table"; file_url: string; file_name: string | null; extracted_text: string | null }

async function ensureParsed(supabase: SupabaseClient, d: Doc): Promise<string> {
  if (d.extracted_text) return d.extracted_text;
  try {
    const { data, error } = await supabase.storage.from("documents").download(d.file_url);
    if (error || !data) throw error ?? new Error("download failed");
    const buf = await data.arrayBuffer();
    const name = (d.file_name ?? d.file_url).toLowerCase();
    const text = name.endsWith(".pdf") ? await parsePdf(buf) : (await parseSpreadsheet(buf, name)).text;
    await supabase.from("documents").update({ extracted_text: text, status: "parsed" }).eq("id", d.id);
    return text;
  } catch {
    await supabase.from("documents").update({ status: "failed" }).eq("id", d.id);
    return "";
  }
}

/** `supabase` is the caller's RLS-bound client; the admin client writes the report. */
export async function runUnderwriting(supabase: SupabaseClient, companyId: string) {
  const admin = createAdminClient();

  const { data: company } = await supabase.from("companies")
    .select("id, name, sector, business_model, stage, founder_ownership_pct").eq("id", companyId).single();
  if (!company) throw new Error("Company not found");

  const { data: docRows } = await supabase.from("documents")
    .select("id, type, file_url, file_name, extracted_text").eq("company_id", companyId);
  const docs = (docRows ?? []) as Doc[];

  // 1. Parse documents
  const text = { deck: "", financials: "", cap_table: "" };
  for (const d of docs) text[d.type] += (await ensureParsed(supabase, d)) + "\n";

  const { data: manual } = await supabase.from("financial_snapshots").select("*")
    .eq("company_id", companyId).eq("source", "manual").order("created_at", { ascending: false }).limit(1).maybeSingle();

  // 2. Extract + normalize (Sonnet)
  const hasText = Boolean(text.deck.trim() || text.financials.trim() || text.cap_table.trim());
  const ex: Extraction = hasText
    ? await callTool({
        model: MODELS.fast, system: EXTRACT_SYSTEM, schema: ExtractionSchema,
        toolName: "record_extraction", toolDescription: "Record structured metrics and facts extracted from the data room.",
        user: extractUser({ deck: text.deck.slice(0, CAPS.deck), financials: text.financials.slice(0, CAPS.financials), capTable: text.cap_table.slice(0, CAPS.capTable) }),
        maxTokens: 6000,
      })
    : { metrics: nullMetrics(), deck_claims: nullMetrics(), facts: { problem: null, solution: null, market: null, moat: null, team: null, traction_notes: null, capital_ask: null, use_of_funds: null, customer_concentration_pct: null, founder_ownership_pct: null, cap_table_notes: null }, normalized_table: [] };

  // 3. Merge (manual entries win), derive, check consistency
  const merged: Metrics = { ...ex.metrics };
  if (manual) for (const k of METRIC_KEYS) if (manual[k] != null) merged[k] = Number(manual[k]);
  const derived = deriveMetrics(merged);
  const metrics = { ...merged, mrr: derived.mrr, arr: derived.arr, runway_months: derived.runway_months };
  const inconsistencies = findInconsistencies(ex.deck_claims, ex.metrics);

  let snapshotId: string | null = manual?.id ?? null;
  if (text.financials.trim()) {
    const { data: snap } = await supabase.from("financial_snapshots").insert({
      company_id: companyId, source: "extracted", ...metrics, inconsistencies,
      missing_metrics: METRIC_KEYS.filter((k) => metrics[k] == null), raw_table_json: ex.normalized_table,
    }).select("id").single();
    snapshotId = snap?.id ?? snapshotId;
  }

  // 4. Deterministic scoring + flags
  const det = scoreDeterministic({
    metrics, inconsistencies, businessModel: company.business_model, stage: company.stage,
    docs: { deck: !!text.deck.trim(), financials: !!text.financials.trim(), cap_table: !!text.cap_table.trim(), manualMetrics: !!manual },
    customerConcentrationPct: ex.facts.customer_concentration_pct, founderOwnershipPct: ex.facts.founder_ownership_pct,
  });

  // 5. Memo + red-flag reasoning (Opus)
  const uw = await callTool({
    model: MODELS.deep, system: UNDERWRITE_SYSTEM, schema: UnderwritingSchema,
    toolName: "record_underwriting", toolDescription: "Record the IC memo, narrative score and red flags.",
    user: underwriteUser({
      company, metrics, facts: ex.facts, flags: det.flags,
      dataRoom: { deck: !!text.deck.trim(), financials: !!text.financials.trim(), cap_table: !!text.cap_table.trim(), manual_metrics: !!manual },
      deckExcerpt: text.deck.slice(0, 20_000),
    }),
    maxTokens: 10_000,
  });

  // Never let the model drop a deterministic flag.
  const seen = new Set(uw.red_flags.map((f) => f.id));
  const flags: RedFlag[] = [...uw.red_flags, ...det.flags.filter((f) => !seen.has(f.id))]
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

  const { total, breakdown } = combine(det, uw.narrative_score);
  const memo = HEURISTICS_VALIDATED ? uw.ic_memo_markdown
    : `${uw.ic_memo_markdown}\n\n---\n*Benchmarks used in scoring are provisional defaults and have not been validated by the platform operator.*`;

  // 6. Persist (service role)
  const { data: last } = await admin.from("underwriting_reports").select("version")
    .eq("company_id", companyId).order("version", { ascending: false }).limit(1).maybeSingle();
  const { data: report, error } = await admin.from("underwriting_reports").insert({
    company_id: companyId, snapshot_id: snapshotId, version: (last?.version ?? 0) + 1,
    readiness_score: total, score_breakdown_json: breakdown, ic_memo_markdown: memo,
    red_flags_json: flags, model_used: `${MODELS.fast}+${MODELS.deep}`,
  }).select("id, version").single();
  if (error) throw error;
  await admin.from("companies").update({
    readiness_score: total,
    // Keep a founder-entered ownership figure; otherwise take the extracted one.
    ...(ex.facts.founder_ownership_pct != null && ex.facts.founder_ownership_pct > 0 && ex.facts.founder_ownership_pct <= 100 && company.founder_ownership_pct == null
      ? { founder_ownership_pct: ex.facts.founder_ownership_pct } : {}),
  }).eq("id", companyId);

  return { reportId: report.id, version: report.version, readiness: total };
}
