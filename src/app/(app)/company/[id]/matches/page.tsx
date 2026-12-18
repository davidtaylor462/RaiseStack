import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Select, Input } from "@/components/ui/field";
import { GenerateMatches } from "@/components/matches/generate-button";
import { RequestIntro } from "@/components/matches/request-intro";
import { INTRO_MIN_READINESS } from "@/lib/heuristics/benchmarks";
import { PROVIDER_PUBLIC_COLUMNS } from "@/lib/ai/matching";
import { STAGES } from "@/lib/constants";
import { usd } from "@/components/capital/format";

const TYPE_LABEL: Record<string, string> = { vc: "Venture capital", angel: "Angel / family office", rbf: "Revenue-based financing", venture_debt: "Venture debt", grant: "Grant" };
const STATUS_LABEL: Record<string, string> = { suggested: "Suggested", requested: "Intro requested", introduced: "Introduced", in_diligence: "In diligence", passed: "Passed" };

export default async function MatchesPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ type?: string; stage?: string; geo?: string; check?: string }>;
}) {
  const { id } = await params;
  const f = await searchParams;
  const supabase = await createClient();
  const { data: company } = await supabase.from("companies").select("id, readiness_score").eq("id", id).maybeSingle();
  if (!company) notFound();

  const { data: matches } = await supabase.from("matches")
    .select("id, provider_id, fit_score, rationale, status, investor_feedback, admin_note").eq("company_id", id).order("fit_score", { ascending: false });

  // Providers are read server-side with an explicit safe column list (no contact details).
  const admin = createAdminClient();
  let q = admin.from("capital_providers").select(PROVIDER_PUBLIC_COLUMNS).order("firm_name");
  if (f.type) q = q.eq("type", f.type);
  if (f.stage) q = q.contains("stages_json", [f.stage]);
  const check = Number(f.check);
  if (check > 0) q = q.lte("min_check", check).gte("max_check", check);
  const { data: all } = await q;
  const directory = (all ?? []).filter((p) => !f.geo || (p.geographies_json as string[]).some((g) => g === f.geo || g === "Global"));
  const { data: matchedProviders } = await admin.from("capital_providers").select(PROVIDER_PUBLIC_COLUMNS).in("id", (matches ?? []).map((m) => m.provider_id));
  const prov = new Map((matchedProviders ?? []).map((p) => [p.id, p]));

  const score = company.readiness_score ?? 0;
  const locked = score < INTRO_MIN_READINESS;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-semibold">Capital providers</h1>
          <p className="text-sm text-muted-foreground">Ranked by fit with your stage, sector, capital need and thesis. Intros are curated to protect investor signal.</p>
        </div>
        <GenerateMatches companyId={id} hasMatches={(matches ?? []).length > 0} />
      </div>

      <p className={`rounded-sm border px-3 py-2 text-sm ${locked ? "border-warn/40 bg-muted" : "border-ok/40 bg-muted"}`}>
        Readiness <span className="num font-medium">{score}</span> · intros unlock at <span className="num">{INTRO_MIN_READINESS}</span>.{" "}
        {locked ? <>Close your <Link className="text-accent underline" href={`/company/${id}/red-flags`}>red flags</Link> and re-run underwriting.</> : "You can request intros."}
      </p>

      <Card>
        <CardHeader title="Your matches" />
        {(matches ?? []).length === 0 ? <CardBody className="text-sm text-muted-foreground">No matches yet. Click &quot;Find matches&quot; (requires an underwriting report).</CardBody> : (
          <ul className="divide-y divide-border">
            {matches!.map((m) => {
              const p = prov.get(m.provider_id);
              if (!p) return null;
              return (
                <li key={m.id} className="flex items-start justify-between gap-6 p-5">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="num rounded-sm bg-accent px-1.5 py-0.5 text-xs text-accent-foreground">{m.fit_score}</span>
                      <span className="font-medium">{p.firm_name}</span>
                      {p.is_demo && <span className="rounded-sm border border-border px-1.5 text-[10px] uppercase text-muted-foreground">Demo</span>}
                      {p.is_network_verified && <span className="text-xs text-ok">✓ Verified</span>}
                    </div>
                    <p className="text-xs text-muted-foreground">{TYPE_LABEL[p.type]} · <span className="num">{usd(p.min_check)}–{usd(p.max_check)}</span> · {(p.stages_json as string[]).join(", ")}</p>
                    <p className="text-sm">{m.rationale}</p>
                    {m.admin_note && <p className="text-xs text-warn">Curator note: {m.admin_note}</p>}
                    {m.investor_feedback && <p className="text-sm"><b>Investor feedback:</b> {m.investor_feedback}</p>}
                  </div>
                  <div className="shrink-0">
                    {m.status === "suggested"
                      ? <RequestIntro matchId={m.id} disabledReason={locked ? `Needs readiness ${INTRO_MIN_READINESS}+` : undefined} />
                      : <span className="rounded-sm bg-muted px-2 py-1 text-xs">{STATUS_LABEL[m.status]}</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader title="Browse the directory" description="Structured filters across the curated network." />
        <CardBody className="space-y-4">
          <form className="grid gap-3 sm:grid-cols-5">
            <Field label="Instrument"><Select name="type" defaultValue={f.type ?? ""}><option value="">Any</option>{Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <Field label="Stage"><Select name="stage" defaultValue={f.stage ?? ""}><option value="">Any</option>{STAGES.map((s) => <option key={s}>{s}</option>)}</Select></Field>
            <Field label="Geography"><Select name="geo" defaultValue={f.geo ?? ""}><option value="">Any</option>{["US", "Canada", "UK", "EU"].map((s) => <option key={s}>{s}</option>)}</Select></Field>
            <Field label="Check size ($)"><Input name="check" type="number" min={0} step={10000} defaultValue={f.check ?? ""} className="num" /></Field>
            <div className="flex items-end"><Button variant="outline">Filter</Button></div>
          </form>
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="py-2">Firm</th><th>Type</th><th>Check</th><th>Stages</th><th>Sectors</th></tr></thead>
            <tbody className="divide-y divide-border">
              {directory.map((p) => (
                <tr key={p.id} className="align-top">
                  <td className="py-2 pr-3 font-medium">{p.firm_name}{p.is_demo && <span className="ml-2 text-[10px] uppercase text-muted-foreground">demo</span>}<p className="max-w-sm text-xs font-normal text-muted-foreground">{p.thesis_summary}</p></td>
                  <td className="pr-3">{TYPE_LABEL[p.type]}</td>
                  <td className="num pr-3">{usd(p.min_check)}–{usd(p.max_check)}</td>
                  <td className="pr-3 text-xs">{(p.stages_json as string[]).join(", ")}</td>
                  <td className="text-xs">{(p.sectors_json as string[]).join(", ")}</td>
                </tr>
              ))}
              {directory.length === 0 && <tr><td colSpan={5} className="py-4 text-muted-foreground">No providers match these filters.</td></tr>}
            </tbody>
          </table>
        </CardBody>
      </Card>
    </div>
  );
}
