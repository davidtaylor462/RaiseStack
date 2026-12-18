"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { SECTORS, BUSINESS_MODELS, STAGES, COUNTRIES } from "@/lib/constants";

const schema = z.object({
  name: z.string().trim().min(1, "Company name is required").max(120),
  website: z.string().trim().max(200).optional(),
  sector: z.enum(SECTORS as [string, ...string[]]),
  business_model: z.enum(BUSINESS_MODELS as [string, ...string[]]),
  stage: z.enum(STAGES as [string, ...string[]]),
  hq_country: z.enum(COUNTRIES as [string, ...string[]]),
});

export async function createCompany(_: { error?: string } | undefined, form: FormData) {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("companies")
    .insert({ ...parsed.data, website: parsed.data.website || null, founder_id: user.id })
    .select("id")
    .single();
  if (error) return { error: error.message };
  redirect(`/company/${data.id}/intake`);
}
