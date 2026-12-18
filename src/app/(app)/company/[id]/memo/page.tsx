import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/print-button";

export default async function MemoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: company } = await supabase.from("companies").select("name").eq("id", id).maybeSingle();
  const { data: r } = await supabase.from("underwriting_reports")
    .select("id, version, ic_memo_markdown, created_at").eq("company_id", id).order("version", { ascending: false }).limit(1).maybeSingle();

  if (!r) return <p className="text-sm text-muted-foreground">No memo yet. <Link className="text-accent underline" href={`/company/${id}/dashboard`}>Run underwriting</Link> first.</p>;

  return (
    <article className="space-y-4">
      <div className="no-print flex items-center justify-between">
        <p className="text-xs text-muted-foreground">v{r.version} · generated {new Date(r.created_at).toLocaleString()}</p>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm"><a href={`/api/memo/${r.id}/export`}>Download Markdown</a></Button>
          <PrintButton />
        </div>
      </div>
      <div className="rounded-sm border border-border bg-card p-8">
        <div className="memo">
          <h1>{company?.name}: Investment Committee Memo</h1>
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{r.ic_memo_markdown}</ReactMarkdown>
        </div>
      </div>
    </article>
  );
}
