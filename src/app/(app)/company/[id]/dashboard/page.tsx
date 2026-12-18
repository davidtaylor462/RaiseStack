import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RunUnderwriting } from "@/components/run-underwriting";
import { ScoreCard } from "@/components/score-card";
import type { ScoreBreakdown, RedFlag } from "@/lib/ai/schemas";

const KPIS = [
  ["ARR", "arr", "$"], ["MRR", "mrr", "$"], ["Gross margin", "gross_margin_pct", "%"],
  ["Monthly burn", "monthly_burn", "$"], ["Cash", "cash_balance", "$"], ["Runway (mo)", "runway_months", ""],
] as const;

function fmt(v: number | null | undefined, unit: string) {
  if (v == null) return "—";
  const n = Math.abs(v) >= 1000 && unit === "$" ? v.toLocaleString("en-US", { maximumFractionDigits: 0 }) : String(Math.round(v * 10) / 10);
  return unit === "$" ? `$${n}` : unit === "%" ? `${n}%` : n;
}

export default async function DashboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: company } = await supabase.from("companies").select("id, name, stage, sector").eq("id", id).maybeSingle();
  if (!company) notFound();
  const { data: snap } = await supabase.from("financial_snapshots").select("*").eq("company_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle();

  const { data: report } = await supabase.from("underwriting_reports")
    .select("id, version, readiness_score, score_breakdown_json, red_flags_json, created_at")
    .eq("company_id", id).order("version", { ascending: false }).limit(1).maybeSingle();
  const flags = (report?.red_flags_json ?? []) as RedFlag[];
  const count = (sev: string) => flags.filter((f) => f.severity === sev).length;

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground">{company.stage} · {company.sector}</p>
          <h1 className="font-serif text-2xl font-semibold">{company.name}</h1>
        </div>
        <Button asChild variant="outline"><Link href={`/company/${id}/intake`}>Edit intake</Link></Button>
      </div>

      <Card>
        <CardHeader title="Key metrics" description={snap ? `Source: ${snap.source}` : "No metrics yet. Add them in intake."} />
        <CardBody className="grid grid-cols-2 gap-px bg-border p-0 sm:grid-cols-3 lg:grid-cols-6">
          {KPIS.map(([label, key, unit]) => (
            <div key={key} className="bg-card p-4">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="num mt-1 text-xl">{fmt(snap?.[key], unit)}</p>
            </div>
          ))}
        </CardBody>
      </Card>

      {report && (
        <ScoreCard score={report.readiness_score} breakdown={report.score_breakdown_json as ScoreBreakdown} version={report.version} />
      )}

      <Card>
        <CardHeader title="Underwriting" description={report ? "Findings from the latest report." : "Generate the IC memo, readiness score and red-flag audit."} />
        <CardBody className="space-y-4">
          {report && (
            <p className="text-sm">
              <span className="num text-danger">{count("critical")}</span> critical ·{" "}
              <span className="num text-warn">{count("high")}</span> high ·{" "}
              <span className="num">{count("medium") + count("low")}</span> other.{" "}
              <Link className="text-accent underline" href={`/company/${id}/red-flags`}>Open checklist</Link>{" · "}
              <Link className="text-accent underline" href={`/company/${id}/memo`}>Read IC memo</Link>
            </p>
          )}
          <RunUnderwriting companyId={id} hasReport={!!report} />
        </CardBody>
      </Card>
    </div>
  );
}
