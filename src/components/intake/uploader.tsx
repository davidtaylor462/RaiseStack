"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { DOC_LIMITS } from "@/lib/constants";
import type { DocumentType } from "@/types/db";

export function Uploader({
  companyId, userId, type, existing,
}: { companyId: string; userId: string; type: DocumentType; existing: string[] }) {
  const cfg = DOC_LIMITS[type];
  const [files, setFiles] = useState<string[]>(existing);
  const [status, setStatus] = useState<{ kind: "idle" | "busy" | "error"; msg?: string }>({ kind: "idle" });

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!(cfg.exts as readonly string[]).includes(ext)) return setStatus({ kind: "error", msg: `Allowed: ${cfg.accept}` });
    if (file.size > cfg.maxMB * 1024 * 1024) return setStatus({ kind: "error", msg: `Max ${cfg.maxMB} MB` });

    setStatus({ kind: "busy" });
    const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${userId}/${companyId}/${type}-${Date.now()}-${safe}`;
    const supabase = createClient();
    const up = await supabase.storage.from("documents").upload(path, file, { contentType: file.type || undefined });
    if (up.error) return setStatus({ kind: "error", msg: up.error.message });

    const res = await fetch("/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId, type, path, name: file.name }),
    });
    if (!res.ok) {
      await supabase.storage.from("documents").remove([path]);
      return setStatus({ kind: "error", msg: (await res.json().catch(() => null))?.error ?? "Upload failed" });
    }
    setFiles((f) => [file.name, ...f]);
    setStatus({ kind: "idle" });
  }

  return (
    <div className="flex items-start justify-between gap-4 border-b border-border py-4 last:border-0">
      <div className="min-w-0">
        <p className="font-medium">{cfg.label}</p>
        <p className="text-xs text-muted-foreground">{cfg.accept.replaceAll(",", " · ")} · up to {cfg.maxMB} MB</p>
        {files.length > 0 && (
          <ul className="mt-2 space-y-0.5 text-xs">
            {files.map((f, i) => <li key={i} className="truncate text-ok">✓ {f}</li>)}
          </ul>
        )}
        {status.kind === "error" && <p role="alert" className="mt-2 text-xs text-danger">{status.msg}</p>}
      </div>
      <Button asChild variant="outline" size="sm" className={status.kind === "busy" ? "pointer-events-none opacity-50" : ""}>
        <label className="cursor-pointer">
          {status.kind === "busy" ? "Uploading…" : files.length ? "Add another" : "Upload"}
          <input type="file" accept={cfg.accept} className="sr-only" onChange={onPick} />
        </label>
      </Button>
    </div>
  );
}
