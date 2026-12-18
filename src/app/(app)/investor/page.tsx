import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import type { Brief } from "@/components/matches/brief-view";

const LABEL: Record<string, string> = { introduced: "Awaiting your response", in_diligence: "In diligence", passed: "Passed" };

export default async function InvestorHome() {
  const { supabase } = await requireRole(["investor"]);
  // RLS limits this to briefs sent to the investor's own firm.
  const { data: matches } = await supabase.from("matches").select("id, status, fit_score, brief_json, decided_at").order("decided_at", { ascending: false });
  const rows = (matches ?? []).map((m) => ({ ...m, brief: m.brief_json as Brief | null }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold">Deal briefs</h1>
        <p className="text-sm text-muted-foreground">Curated introductions matched to your thesis.</p>
      </div>
      <Card>
        <CardHeader title="Inbox" />
        {rows.length === 0 ? <p className="p-5 text-sm text-muted-foreground">No briefs yet. If you expected some, ask the curator to link your login to your firm.</p> : (
          <ul className="divide-y divide-border">
            {rows.map((m) => (
              <li key={m.id}>
                <Link href={`/investor/${m.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-muted">
                  <span><span className="font-medium">{m.brief?.company.name}</span> <span className="text-xs text-muted-foreground">{m.brief?.company.stage} · {m.brief?.company.sector} · readiness <span className="num">{m.brief?.readiness.score}</span></span></span>
                  <span className={`text-xs ${m.status === "introduced" ? "font-medium text-accent" : "text-muted-foreground"}`}>{LABEL[m.status]}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
