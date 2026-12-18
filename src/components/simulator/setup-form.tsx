"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { createSession } from "@/app/(app)/company/[id]/simulator/actions";

export function SetupForm({ companyId, targets }: { companyId: string; targets: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState(createSession, undefined);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-3">
      <input type="hidden" name="companyId" value={companyId} />
      <Field label="Target investor" hint="Grounds the questions in their thesis. Your matched providers are listed first.">
        <Select name="providerId" defaultValue="">
          <option value="">Generic skeptical investor</option>
          {targets.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </Select>
      </Field>
      <Field label="Interviewer (generic only)" hint="Ignored when you pick a target: debt, RBF and grants get a credit underwriter.">
        <Select name="persona" defaultValue="lead_partner">
          <option value="lead_partner">Lead Partner (equity)</option>
          <option value="credit_underwriter">Credit Underwriter (non-dilutive)</option>
        </Select>
      </Field>
      <div className="flex items-end"><Button disabled={pending}>{pending ? "Starting…" : "Start practice meeting"}</Button></div>
      {state?.error && <p role="alert" className="text-sm text-danger sm:col-span-3">{state.error}</p>}
    </form>
  );
}
