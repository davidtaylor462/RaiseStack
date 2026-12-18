"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { approveIntro, declineIntro } from "@/app/(app)/admin/actions";

export function AdminActions({ matchId }: { matchId: string }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={pending} onClick={() => start(async () => setError((await approveIntro(matchId)).error ?? null))}>Approve & send brief</Button>
        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason for declining (shown to founder)" className="w-72" aria-label="Decline reason" />
        <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => setError((await declineIntro(matchId, note)).error ?? null))}>Decline</Button>
      </div>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
