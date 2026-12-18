"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function RunUnderwriting({ companyId, hasReport }: { companyId: string; hasReport: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/underwrite", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Underwriting failed");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Underwriting failed");
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-2">
      <Button onClick={run} disabled={busy}>{busy ? "Underwriting… this can take a minute or two" : hasReport ? "Re-run underwriting" : "Run underwriting"}</Button>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
