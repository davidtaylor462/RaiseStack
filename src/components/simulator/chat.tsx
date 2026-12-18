"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { cn } from "@/lib/utils";

export interface Msg { role: "user" | "assistant"; content: string }

export function Chat({ sessionId, initial, ended, interviewer }: { sessionId: string; initial: Msg[]; ended: boolean; interviewer: string }) {
  const router = useRouter();
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  async function send(content: string) {
    setBusy(true); setError(null);
    setMsgs((m) => (content ? [...m, { role: "user", content }, { role: "assistant", content: "" }] : [...m, { role: "assistant", content: "" }]));
    try {
      const res = await fetch(`/api/simulator/${sessionId}/message`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }),
      });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.error ?? "Failed to reach the investor");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = dec.decode(value, { stream: true });
        setMsgs((m) => m.map((x, i) => (i === m.length - 1 ? { ...x, content: x.content + chunk } : x)));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
      // Roll back the optimistic turn so the founder can resend.
      setMsgs((m) => m.slice(0, content ? -2 : -1));
      if (content) setDraft(content);
    } finally { setBusy(false); }
  }

  // Opening question: the interviewer speaks first.
  useEffect(() => {
    if (!ended && initial.length === 0 && !started.current) { started.current = true; void send(""); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function end() {
    setEnding(true); setError(null);
    try {
      const res = await fetch(`/api/simulator/${sessionId}/end`, { method: "POST" });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Failed");
      router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); } finally { setEnding(false); }
  }

  const userTurns = msgs.filter((m) => m.role === "user").length;
  return (
    <div className="flex h-[70vh] flex-col rounded-sm border border-border bg-card">
      <div className="flex-1 space-y-4 overflow-y-auto p-5" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={cn("max-w-[85%] whitespace-pre-wrap rounded-sm px-3 py-2 text-sm", m.role === "user" ? "ml-auto bg-accent text-accent-foreground" : "bg-muted")}>
            <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide opacity-70">{m.role === "user" ? "You" : interviewer}</p>
            {m.content || <span className="opacity-60">…</span>}
          </div>
        ))}
        <div ref={bottom} />
      </div>
      {!ended && (
        <div className="space-y-2 border-t border-border p-3">
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Textarea rows={3} value={draft} disabled={busy || ending} maxLength={4000} aria-label="Your answer" placeholder="Answer the question. Cmd/Ctrl+Enter to send."
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && draft.trim() && !busy) { const c = draft.trim(); setDraft(""); void send(c); } }} />
          <div className="flex justify-between">
            <Button variant="outline" size="sm" disabled={busy || ending || userTurns < 2} onClick={end} title={userTurns < 2 ? "Answer at least two questions first" : undefined}>
              {ending ? "Preparing debrief…" : "End meeting & get debrief"}
            </Button>
            <Button disabled={busy || ending || !draft.trim()} onClick={() => { const c = draft.trim(); setDraft(""); void send(c); }}>{busy ? "Listening…" : "Send"}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
