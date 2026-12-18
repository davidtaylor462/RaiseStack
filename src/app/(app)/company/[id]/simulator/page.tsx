import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { SetupForm } from "@/components/simulator/setup-form";
import type { Debrief } from "@/lib/ai/schemas";

export default async function SimulatorHome({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: company } = await supabase.from("companies").select("id").eq("id", id).maybeSingle();
  if (!company) notFound();

  const { data: report } = await supabase.from("underwriting_reports").select("id").eq("company_id", id).limit(1).maybeSingle();
  const { data: matches } = await supabase.from("matches").select("provider_id, fit_score").eq("company_id", id).order("fit_score", { ascending: false });
  const { data: sessions } = await supabase.from("simulator_sessions").select("id, persona, provider_id, summary_json, ended_at, created_at").eq("company_id", id).order("created_at", { ascending: false }).limit(20);

  // Provider names (public columns only), matched providers first.
  const ids = [...new Set([...(matches ?? []).map((m) => m.provider_id), ...(sessions ?? []).map((s) => s.provider_id).filter(Boolean)])] as string[];
  const { data: provs } = ids.length ? await createAdminClient().from("capital_providers").select("id, firm_name").in("id", ids) : { data: [] };
  const name = new Map((provs ?? []).map((p) => [p.id, p.firm_name]));
  const targets = (matches ?? []).filter((m) => name.has(m.provider_id)).map((m) => ({ id: m.provider_id, label: `${name.get(m.provider_id)} (fit ${m.fit_score})` }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold">Partner meeting simulator</h1>
        <p className="text-sm text-muted-foreground">Practice against an investor who has read your underwriting report and goes straight for your weak spots. Nothing here is visible to investors.</p>
      </div>

      {!report ? (
        <p className="text-sm text-muted-foreground">Run underwriting on the <Link className="text-accent underline" href={`/company/${id}/dashboard`}>dashboard</Link> first. The simulator is grounded in your report.</p>
      ) : (
        <Card><CardHeader title="New practice meeting" /><CardBody><SetupForm companyId={id} targets={targets} /></CardBody></Card>
      )}

      <Card>
        <CardHeader title="Past meetings" />
        {(sessions ?? []).length === 0 ? <CardBody className="text-sm text-muted-foreground">None yet.</CardBody> : (
          <ul className="divide-y divide-border">
            {sessions!.map((s) => {
              const d = s.summary_json as Debrief | null;
              return (
                <li key={s.id}>
                  <Link href={`/company/${id}/simulator/${s.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-muted">
                    <span>{s.provider_id ? name.get(s.provider_id) ?? "Investor" : "Generic investor"} <span className="text-xs text-muted-foreground">· {s.persona === "lead_partner" ? "Lead Partner" : "Credit Underwriter"} · {new Date(s.created_at).toLocaleDateString()}</span></span>
                    <span className="text-xs text-muted-foreground">{s.ended_at ? <>Meeting score <span className="num">{d?.meeting_score ?? "—"}</span></> : "In progress"}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
