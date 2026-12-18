import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Modeler } from "@/components/capital/modeler";
import { Recommendation } from "@/components/capital/recommendation";
import { buildCandidates } from "@/lib/finance/capital";
import { toProfile } from "@/lib/ai/capital";
import type { CapitalCommentary } from "@/lib/ai/schemas";

export default async function CapitalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: company } = await supabase.from("companies").select("id, name, stage, founder_ownership_pct").eq("id", id).maybeSingle();
  if (!company) notFound();
  const { data: snap } = await supabase.from("financial_snapshots").select("*").eq("company_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data: report } = await supabase.from("underwriting_reports").select("capital_stack_rec_json").eq("company_id", id).order("version", { ascending: false }).limit(1).maybeSingle();

  const profile = toProfile(snap, company);
  if (!profile) {
    return <p className="text-sm text-muted-foreground">Add monthly burn and cash in <Link className="text-accent underline" href={`/company/${id}/intake`}>Intake</Link> to model your capital stack.</p>;
  }

  const { need, candidates, recommended, eligibility } = buildCandidates(profile);
  const rec = report?.capital_stack_rec_json as Parameters<typeof Recommendation>[0]["rec"] & { commentary: CapitalCommentary } | null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold">Capital stack & dilution</h1>
        <p className="text-sm text-muted-foreground">
          Model equity, revenue-based financing and venture debt side by side. Valuations and debt terms are assumptions, not offers; non-dilutive eligibility uses provisional rules.
        </p>
      </div>
      {report ? <Recommendation companyId={id} rec={rec} /> : (
        <p className="text-sm text-muted-foreground">Run underwriting on the <Link className="text-accent underline" href={`/company/${id}/dashboard`}>dashboard</Link> to get an AI recommendation. The calculator below works now.</p>
      )}
      <Modeler
        profile={profile} eligibility={eligibility} need={need} ownershipAssumed={company.founder_ownership_pct == null}
        initial={(rec?.candidates.find((c) => c.key === rec.recommended_key) as { input: typeof recommended.input } | undefined)?.input ?? recommended.input}
        presets={candidates.map((c) => ({ key: c.key, label: c.label, input: c.input }))}
      />
    </div>
  );
}
