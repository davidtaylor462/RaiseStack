"use client";

import { useOptimistic, useTransition } from "react";
import { cn } from "@/lib/utils";
import type { RedFlag } from "@/lib/ai/schemas";
import { toggleChecklist } from "@/app/(app)/company/[id]/red-flags/actions";

const SEV: Record<RedFlag["severity"], string> = {
  critical: "bg-danger text-white", high: "bg-warn text-white", medium: "bg-muted", low: "bg-muted text-muted-foreground",
};

export function RedFlagChecklist({ reportId, flags, initial }: { reportId: string; flags: RedFlag[]; initial: Record<string, boolean> }) {
  const [state, setState] = useOptimistic(initial, (s, u: { id: string; done: boolean }) => ({ ...s, [u.id]: u.done }));
  const [, start] = useTransition();
  const done = flags.filter((f) => state[f.id]).length;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground"><span className="num">{done}</span> of <span className="num">{flags.length}</span> resolved</p>
      <ul className="divide-y divide-border rounded-sm border border-border bg-card">
        {flags.map((f) => (
          <li key={f.id} className="flex gap-3 p-4">
            <input
              type="checkbox" className="mt-1 size-4 accent-[var(--accent)]" checked={!!state[f.id]}
              aria-label={`Mark resolved: ${f.issue}`}
              onChange={(e) => start(async () => { setState({ id: f.id, done: e.target.checked }); await toggleChecklist({ reportId, flagId: f.id, done: e.target.checked }); })}
            />
            <div className={cn("space-y-1", state[f.id] && "opacity-50")}>
              <div className="flex items-center gap-2">
                <span className={cn("rounded-sm px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide", SEV[f.severity])}>{f.severity}</span>
                <span className="text-xs uppercase tracking-wide text-muted-foreground">{f.category.replace("_", " ")}</span>
              </div>
              <p className="font-medium">{f.issue}</p>
              <p className="text-sm text-muted-foreground"><span className="font-medium text-foreground">Fix:</span> {f.fix}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
