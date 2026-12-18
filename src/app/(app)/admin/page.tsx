import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildBrief } from "@/lib/matching/brief";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { AdminActions } from "@/components/matches/admin-actions";
import { BriefView, type Brief } from "@/components/matches/brief-view";

export default async function AdminPage() {
  await requireRole(["admin"]);
  const admin = createAdminClient();
  const { data: pending } = await admin.from("matches")
    .select("id, company_id, fit_score, rationale, requested_at, capital_providers(firm_name, type, is_demo)").eq("status", "requested").order("requested_at");
  const { data: recent } = await admin.from("matches")
    .select("id, status, decided_at, fit_score, companies(name), capital_providers(firm_name)").in("status", ["introduced", "in_diligence", "passed"]).order("decided_at", { ascending: false }).limit(15);

  const one = <T,>(x: T | T[] | null) => (Array.isArray(x) ? x[0] : x) as T;
  const items = await Promise.all((pending ?? []).map(async (m) => ({ m, brief: (await buildBrief(admin, m.company_id, m).catch(() => null)) as Brief | null })));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold">Curator queue</h1>
        <p className="text-sm text-muted-foreground">Approve only the intros you would stake your reputation on. Investors see the brief below, never the founder-only red flags.</p>
      </div>
      {items.length === 0 && <p className="text-sm text-muted-foreground">No pending intro requests.</p>}
      {items.map(({ m, brief }) => {
        const prov = one(m.capital_providers as { firm_name: string; type: string; is_demo: boolean } | { firm_name: string; type: string; is_demo: boolean }[] | null);
        return (
          <Card key={m.id}>
            <CardHeader title={`${brief?.company.name ?? "Company"} → ${prov?.firm_name}`} description={`Fit ${m.fit_score} · ${prov?.type} · requested ${m.requested_at ? new Date(m.requested_at).toLocaleDateString() : ""}`} />
            <CardBody className="space-y-4">
              <p className="text-sm">{m.rationale}</p>
              {brief ? <details><summary className="cursor-pointer text-sm text-accent">Preview the brief investors will receive</summary><div className="mt-4"><BriefView brief={brief} /></div></details>
                : <p className="text-sm text-danger">Brief could not be built. The company may have no report.</p>}
              <AdminActions matchId={m.id} />
            </CardBody>
          </Card>
        );
      })}
      <Card>
        <CardHeader title="Recent decisions" />
        <ul className="divide-y divide-border text-sm">
          {(recent ?? []).map((r) => (
            <li key={r.id} className="flex justify-between px-5 py-2">
              <span>{one(r.companies as { name: string } | { name: string }[] | null)?.name} → {one(r.capital_providers as { firm_name: string } | { firm_name: string }[] | null)?.firm_name}</span>
              <span className="text-xs text-muted-foreground">{r.status.replace("_", " ")}</span>
            </li>
          ))}
          {(recent ?? []).length === 0 && <li className="px-5 py-3 text-muted-foreground">Nothing yet.</li>}
        </ul>
      </Card>
    </div>
  );
}
