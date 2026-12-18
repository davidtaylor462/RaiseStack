import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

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

      <Card>
        <CardHeader title="Underwriting" description="Readiness score, IC memo and red-flag audit appear here." />
        <CardBody className="text-sm text-muted-foreground">Not yet run.</CardBody>
      </Card>
    </div>
  );
}
