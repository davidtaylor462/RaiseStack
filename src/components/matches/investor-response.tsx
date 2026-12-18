"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { respondToBrief } from "@/app/(app)/investor/actions";

export function InvestorResponse({ matchId }: { matchId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState<string | null>(null);
  const send = (decision: "accept" | "pass") => start(async () => {
    const r = await respondToBrief({ matchId, decision, feedback });
    if (r.error) setError(r.error); else router.push("/investor");
  });
  return (
    <div className="space-y-3 rounded-sm border border-border bg-card p-5">
      <h2 className="text-sm font-semibold">Your response</h2>
      <Textarea rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Feedback for the founder (required if you pass; optional otherwise)" aria-label="Feedback" />
      <div className="flex gap-2">
        <Button disabled={pending} onClick={() => send("accept")}>Accept: start diligence</Button>
        <Button variant="outline" disabled={pending} onClick={() => send("pass")}>Pass with feedback</Button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
