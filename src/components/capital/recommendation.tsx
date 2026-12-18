"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import type { CapitalCommentary } from "@/lib/ai/schemas";

export function Recommendation({ companyId, rec }: {
  companyId: string;
  rec: { recommended_key: string; commentary: CapitalCommentary; candidates: { key: string; label: string; score: number }[] } | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/capital/recommend", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId }) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Failed");
      router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }

  const c = rec?.commentary;
  return (
    <Card>
      <CardHeader title="Recommended capital stack" description="Candidates are ranked by deterministic rules (runway, ownership kept, cost). Claude explains the result." />
      <CardBody className="space-y-4">
        {c && rec ? (
          <>
            <p className="font-serif text-lg">{c.headline}</p>
            <p className="text-sm">{c.rationale}</p>
            <div className="flex flex-wrap gap-2 text-xs">
              {rec.candidates.map((x) => (
                <span key={x.key} className={`rounded-sm border px-2 py-1 ${x.key === rec.recommended_key ? "border-accent bg-accent text-accent-foreground" : "border-border"}`}>
                  {x.label} · <span className="num">{x.score}</span>
                </span>
              ))}
            </div>
            <div className="grid gap-4 text-sm sm:grid-cols-3">
              <div><p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Why not the others</p><ul className="space-y-1">{c.why_not.map((w) => <li key={w.option}><b>{w.option}:</b> {w.reason}</li>)}</ul></div>
              <div><p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Risks</p><ul className="list-disc space-y-1 pl-4">{c.risks.map((r) => <li key={r}>{r}</li>)}</ul></div>
              <div><p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Sequencing</p><ol className="list-decimal space-y-1 pl-4">{c.sequencing.map((r) => <li key={r}>{r}</li>)}</ol></div>
            </div>
          </>
        ) : <p className="text-sm text-muted-foreground">No recommendation yet.</p>}
        <div>
          <Button onClick={generate} disabled={busy} variant={c ? "outline" : "default"}>{busy ? "Analyzing…" : c ? "Regenerate" : "Generate recommendation"}</Button>
          {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
        </div>
      </CardBody>
    </Card>
  );
}
