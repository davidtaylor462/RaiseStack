import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { BriefView, type Brief } from "@/components/matches/brief-view";
import { InvestorResponse } from "@/components/matches/investor-response";

export default async function BriefPage({ params }: { params: Promise<{ matchId: string }> }) {
  const { matchId } = await params;
  const { supabase } = await requireRole(["investor"]);
  const { data: m } = await supabase.from("matches").select("id, status, brief_json, investor_feedback").eq("id", matchId).maybeSingle();
  if (!m || !m.brief_json) notFound();

  return (
    <div className="space-y-6">
      <BriefView brief={m.brief_json as Brief} />
      {m.status === "introduced" ? <InvestorResponse matchId={m.id} /> : (
        <p className="rounded-sm border border-border bg-muted px-3 py-2 text-sm">You responded: <b>{m.status === "in_diligence" ? "accepted" : "passed"}</b>.{m.investor_feedback && ` “${m.investor_feedback}”`}</p>
      )}
    </div>
  );
}
