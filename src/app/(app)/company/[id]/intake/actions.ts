"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { deriveMetrics } from "@/lib/finance/metrics";

const num = z.preprocess(
  (v) => (v === "" || v == null ? null : Number(v)),
  z.number().finite().nullable(),
);
const schema = z.object({
  companyId: z.string().uuid(),
  mrr: num, arr: num,
  gross_margin_pct: num.refine((v) => v == null || (v >= -100 && v <= 100), "Gross margin must be between -100 and 100"),
  monthly_burn: num, cash_balance: num,
  mom_growth_pct: num, cac: num, ltv: num, nrr: num,
});

export async function saveManualSnapshot(_: { error?: string } | undefined, form: FormData) {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { companyId, ...m } = parsed.data;

  const d = deriveMetrics(m);
  const supabase = await createClient();
  const { error } = await supabase.from("financial_snapshots").insert({
    company_id: companyId, source: "manual", ...m, mrr: d.mrr, arr: d.arr, runway_months: d.runway_months,
    missing_metrics: (["mrr", "gross_margin_pct", "monthly_burn", "cash_balance", "cac", "ltv", "nrr"] as const)
      .filter((k) => (k === "mrr" ? d.mrr : m[k]) == null),
  });
  if (error) return { error: error.message };
  redirect(`/company/${companyId}/dashboard`);
}
