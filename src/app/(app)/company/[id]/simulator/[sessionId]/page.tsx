import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Chat, type Msg } from "@/components/simulator/chat";
import { PROVIDER_PUBLIC_COLUMNS } from "@/lib/ai/matching";
import type { Debrief, RedFlag } from "@/lib/ai/schemas";

export default async function SessionPage({ params }: { params: Promise<{ id: string; sessionId: string }> }) {
  const { id, sessionId } = await params;
  const supabase = await createClient();
  const { data: s } = await supabase.from("simulator_sessions")
    .select("id, company_id, provider_id, report_id, persona, summary_json, ended_at").eq("id", sessionId).eq("company_id", id).maybeSingle();
  if (!s) notFound();

  const { data: rows } = await supabase.from("simulator_messages").select("role, content").eq("session_id", s.id).order("seq");
  const { data: report } = await supabase.from("underwriting_reports").select("red_flags_json, readiness_score").eq("id", s.report_id ?? "").maybeSingle();
  const provider = s.provider_id ? (await createAdminClient().from("capital_providers").select(PROVIDER_PUBLIC_COLUMNS).eq("id", s.provider_id).maybeSingle()).data : null;

  const flags = ((report?.red_flags_json ?? []) as RedFlag[]).filter((f) => f.severity === "critical" || f.severity === "high").slice(0, 6);
  const debrief = s.summary_json as Debrief | null;
  const interviewer = s.persona === "lead_partner" ? "Lead Partner" : "Credit Underwriter";

  return (
    <div className="space-y-6">
      <Link href={`/company/${id}/simulator`} className="text-sm text-accent underline">← All meetings</Link>
      <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
        <aside className="space-y-4">
          <Card>
            <CardHeader title="Your interviewer" />
            <CardBody className="space-y-2 text-sm">
              <p className="font-medium">{interviewer}{provider ? ` · ${provider.firm_name}` : " · generic"}</p>
              {provider ? <p className="text-muted-foreground">{provider.thesis_summary}</p> : <p className="text-muted-foreground">Generalist and skeptical.</p>}
            </CardBody>
          </Card>
          <details className="rounded-sm border border-border bg-card" open={!s.ended_at}>
            <summary className="cursor-pointer px-5 py-3 text-sm font-semibold">Likely pressure points</summary>
            <ul className="space-y-2 border-t border-border p-5 text-sm">
              {flags.length === 0 && <li className="text-muted-foreground">No critical or high flags. Expect general diligence questions.</li>}
              {flags.map((f) => <li key={f.id}><span className="mr-1 text-[10px] font-semibold uppercase text-danger">{f.severity}</span>{f.issue}</li>)}
            </ul>
          </details>
        </aside>

        <div className="space-y-6">
          <Chat sessionId={s.id} initial={(rows ?? []) as Msg[]} ended={!!s.ended_at} interviewer={interviewer} />
          {debrief && (
            <Card>
              <CardHeader title="Debrief" description="Judged on the answers you actually gave." />
              <CardBody className="space-y-5 text-sm">
                <div className="flex items-start gap-6">
                  <div><p className="num text-5xl font-medium leading-none">{debrief.meeting_score}</p><p className="mt-1 text-xs text-muted-foreground">meeting score</p></div>
                  <p>{debrief.verdict}</p>
                </div>
                {debrief.strengths.length > 0 && <div><p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">What worked</p><ul className="list-disc space-y-1 pl-5">{debrief.strengths.map((x) => <li key={x}>{x}</li>)}</ul></div>}
                <div className="space-y-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Where you lost ground</p>
                  {debrief.weaknesses.map((w) => (
                    <div key={w.topic} className="space-y-1 border-l-2 border-danger pl-3">
                      <p className="font-medium">{w.topic}</p>
                      <p className="text-muted-foreground">{w.what_happened}</p>
                      <p><b>Stronger answer:</b> {w.better_answer}</p>
                    </div>
                  ))}
                </div>
                {debrief.prep_next.length > 0 && <div><p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Prepare before the real meeting</p><ol className="list-decimal space-y-1 pl-5">{debrief.prep_next.map((x) => <li key={x}>{x}</li>)}</ol></div>}
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
