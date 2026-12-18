"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { saveManualSnapshot } from "@/app/(app)/company/[id]/intake/actions";

const FIELDS: [name: string, label: string, hint?: string][] = [
  ["mrr", "MRR ($)"], ["arr", "ARR ($)", "Leave blank to derive from MRR"],
  ["gross_margin_pct", "Gross margin (%)"], ["mom_growth_pct", "MoM growth (%)"],
  ["monthly_burn", "Monthly net burn ($)"], ["cash_balance", "Cash on hand ($)"],
  ["cac", "CAC ($)"], ["ltv", "LTV ($)"], ["nrr", "NRR (%)"],
];

export function ManualForm({ companyId }: { companyId: string }) {
  const [state, action, pending] = useActionState(saveManualSnapshot, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="companyId" value={companyId} />
      <div className="grid gap-4 sm:grid-cols-3">
        {FIELDS.map(([n, l, h]) => (
          <Field key={n} label={l} hint={h}><Input name={n} type="number" step="any" className="num" /></Field>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Runway is computed from cash and burn. Blank fields are flagged as missing.</p>
      {state?.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <Button disabled={pending}>{pending ? "Saving…" : "Save metrics"}</Button>
    </form>
  );
}
