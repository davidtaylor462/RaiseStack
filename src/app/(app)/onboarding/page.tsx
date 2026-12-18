import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { CompanyForm } from "@/components/intake/company-form";

export default async function OnboardingPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: me } = user ? await supabase.from("profiles").select("role").eq("id", user.id).single() : { data: null };
  if (me?.role === "investor") redirect("/investor");
  if (me?.role === "admin") redirect("/admin");
  const { data: companies } = await supabase
    .from("companies").select("id, name, stage, sector, readiness_score").order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold">Your companies</h1>
        <p className="text-sm text-muted-foreground">Start a deal file. We underwrite it the way an investor would.</p>
      </div>

      {companies && companies.length > 0 && (
        <Card>
          <CardHeader title="Existing deal files" />
          <ul className="divide-y divide-border">
            {companies.map((c) => (
              <li key={c.id}>
                <Link href={`/company/${c.id}/dashboard`} className="flex items-center justify-between px-5 py-3 hover:bg-muted">
                  <span className="font-medium">{c.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {c.stage} · {c.sector} · Readiness <span className="num">{c.readiness_score ?? "—"}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeader title="New company" description="Basic metadata; documents come next." />
        <CardBody><CompanyForm /></CardBody>
      </Card>
    </div>
  );
}
