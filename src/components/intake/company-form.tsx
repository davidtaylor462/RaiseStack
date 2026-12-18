"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { SECTORS, BUSINESS_MODELS, STAGES, COUNTRIES } from "@/lib/constants";
import { createCompany } from "@/app/(app)/onboarding/actions";

export function CompanyForm() {
  const [state, action, pending] = useActionState(createCompany, undefined);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <Field label="Company name"><Input name="name" required /></Field>
      <Field label="Website"><Input name="website" placeholder="https://" /></Field>
      <Field label="Sector"><Select name="sector" required>{SECTORS.map((s) => <option key={s}>{s}</option>)}</Select></Field>
      <Field label="Business model"><Select name="business_model" required>{BUSINESS_MODELS.map((s) => <option key={s}>{s}</option>)}</Select></Field>
      <Field label="Stage"><Select name="stage" required>{STAGES.map((s) => <option key={s}>{s}</option>)}</Select></Field>
      <Field label="HQ country / region"><Select name="hq_country" required>{COUNTRIES.map((s) => <option key={s}>{s}</option>)}</Select></Field>
      <div className="flex items-end"><Button disabled={pending}>{pending ? "Creating…" : "Create company & continue"}</Button></div>
      {state?.error && <p role="alert" className="text-sm text-danger sm:col-span-2">{state.error}</p>}
    </form>
  );
}
