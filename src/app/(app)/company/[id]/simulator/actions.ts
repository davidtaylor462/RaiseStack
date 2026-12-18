"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { SIM_LIMITS } from "@/lib/ai/simulator";

const input = z.object({
  companyId: z.string().uuid(),
  providerId: z.string().uuid().or(z.literal("")),
  persona: z.enum(["lead_partner", "credit_underwriter"]),
});

export async function createSession(_: { error?: string } | undefined, form: FormData): Promise<{ error?: string }> {
  const p = input.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Invalid request" };
  const { companyId, providerId } = p.data;

  const supabase = await createClient(); // RLS: caller must own the company
  const { data: company } = await supabase.from("companies").select("id").eq("id", companyId).maybeSingle();
  if (!company) return { error: "Company not found" };
  const { data: report } = await supabase.from("underwriting_reports").select("id").eq("company_id", companyId).order("version", { ascending: false }).limit(1).maybeSingle();
  if (!report) return { error: "Run underwriting first. The simulator is grounded in your report." };

  const admin = createAdminClient();
  const { count } = await admin.from("simulator_sessions").select("id", { count: "exact", head: true })
    .eq("company_id", companyId).gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
  if ((count ?? 0) >= SIM_LIMITS.maxSessionsPerDay) return { error: `Daily limit of ${SIM_LIMITS.maxSessionsPerDay} practice meetings reached.` };

  // Persona follows the target: debt, RBF and grants get a credit underwriter.
  let persona = p.data.persona;
  if (providerId) {
    const { data: prov } = await admin.from("capital_providers").select("type").eq("id", providerId).maybeSingle();
    if (!prov) return { error: "Provider not found" };
    persona = prov.type === "vc" || prov.type === "angel" ? "lead_partner" : "credit_underwriter";
  }

  const { data: s, error } = await admin.from("simulator_sessions")
    .insert({ company_id: companyId, provider_id: providerId || null, report_id: report.id, persona }).select("id").single();
  if (error || !s) return { error: "Could not start the meeting" };
  redirect(`/company/${companyId}/simulator/${s.id}`);
}
