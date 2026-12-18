import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// [id] is the underwriting report id. RLS restricts to the owner's reports.
export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: r } = await supabase.from("underwriting_reports")
    .select("ic_memo_markdown, version, companies(name)").eq("id", id).maybeSingle();
  if (!r) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const company = (Array.isArray(r.companies) ? r.companies[0]?.name : (r.companies as { name?: string } | null)?.name) ?? "company";
  const slug = company.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "company";
  return new NextResponse(`# ${company}: Investment Committee Memo (v${r.version})\n\n${r.ic_memo_markdown}\n`, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}-ic-memo-v${r.version}.md"`,
    },
  });
}
