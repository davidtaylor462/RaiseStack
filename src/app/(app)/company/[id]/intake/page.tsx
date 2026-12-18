import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Uploader } from "@/components/intake/uploader";
import { ManualForm } from "@/components/intake/manual-form";
import type { DocumentType } from "@/types/db";

export default async function IntakePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: company } = await supabase.from("companies").select("id, name").eq("id", id).maybeSingle();
  if (!user || !company) notFound();

  const { data: docs } = await supabase.from("documents").select("type, file_name").eq("company_id", id).order("uploaded_at", { ascending: false });
  const byType = (t: DocumentType) => (docs ?? []).filter((d) => d.type === t).map((d) => d.file_name ?? "file");

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Deal intake</p>
          <h1 className="font-serif text-2xl font-semibold">{company.name}</h1>
        </div>
        <Button asChild variant="outline"><Link href={`/company/${id}/dashboard`}>Go to dashboard</Link></Button>
      </div>

      <Card>
        <CardHeader title="Data room" description="Upload what you have. Missing items lower your Data Room score, not your chance to proceed." />
        <CardBody className="py-1">
          {(["deck", "financials", "cap_table"] as const).map((t) => (
            <Uploader key={t} type={t} companyId={id} userId={user.id} existing={byType(t)} />
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Manual metrics" description="No spreadsheet? Enter the numbers you know. This also overrides extraction gaps." />
        <CardBody><ManualForm companyId={id} /></CardBody>
      </Card>
    </div>
  );
}
