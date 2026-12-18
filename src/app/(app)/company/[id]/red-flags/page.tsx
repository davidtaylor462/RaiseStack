import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { RedFlagChecklist } from "@/components/red-flag-checklist";
import { HEURISTICS_VALIDATED } from "@/lib/heuristics/benchmarks";
import type { RedFlag } from "@/lib/ai/schemas";

export default async function RedFlagsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: r } = await supabase.from("underwriting_reports")
    .select("id, version, red_flags_json, checklist_state_json").eq("company_id", id).order("version", { ascending: false }).limit(1).maybeSingle();

  if (!r) return <p className="text-sm text-muted-foreground">No audit yet. <Link className="text-accent underline" href={`/company/${id}/dashboard`}>Run underwriting</Link> first.</p>;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-serif text-2xl font-semibold">Diligence red flags</h1>
        <p className="text-sm text-muted-foreground">Founder-only view. Fix these before you open a raise. Report v{r.version}.</p>
        {!HEURISTICS_VALIDATED && (
          <p className="mt-2 rounded-sm border border-border bg-muted px-3 py-2 text-xs">Benchmarks behind these flags are provisional defaults, not yet validated by the platform operator.</p>
        )}
      </div>
      <RedFlagChecklist reportId={r.id} flags={r.red_flags_json as RedFlag[]} initial={(r.checklist_state_json ?? {}) as Record<string, boolean>} />
    </div>
  );
}
