"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { requestIntro } from "@/app/(app)/company/[id]/matches/actions";

export function RequestIntro({ matchId, disabledReason }: { matchId: string; disabledReason?: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-1 text-right">
      <Button size="sm" disabled={pending || !!disabledReason} title={disabledReason}
        onClick={() => start(async () => setError((await requestIntro(matchId)).error ?? null))}>
        {pending ? "Requesting…" : "Request intro"}
      </Button>
      {disabledReason && <p className="max-w-52 text-xs text-muted-foreground">{disabledReason}</p>}
      {error && <p role="alert" className="max-w-64 text-xs text-danger">{error}</p>}
    </div>
  );
}
