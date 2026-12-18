"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { INTRO_MIN_READINESS } from "@/lib/heuristics/benchmarks";

const MAX_PENDING = 5;

export async function requestIntro(matchId: string): Promise<{ error?: string }> {
  if (!z.string().uuid().safeParse(matchId).success) return { error: "Invalid request" };
  const supabase = await createClient(); // RLS: only the owner's matches are visible

  const { data: m } = await supabase.from("matches").select("id, status, company_id, companies(readiness_score)").eq("id", matchId).maybeSingle();
  if (!m) return { error: "Match not found" };
  if (m.status !== "suggested") return { error: "An intro was already requested for this match." };

  const co = Array.isArray(m.companies) ? m.companies[0] : m.companies;
  const score = (co as { readiness_score: number | null } | null)?.readiness_score ?? 0;
  if (score < INTRO_MIN_READINESS)
    return { error: `Intros unlock at a readiness score of ${INTRO_MIN_READINESS}. Yours is ${score}. Work through your red flags and re-run underwriting.` };

  const { count } = await supabase.from("matches").select("id", { count: "exact", head: true }).eq("company_id", m.company_id).eq("status", "requested");
  if ((count ?? 0) >= MAX_PENDING) return { error: `You have ${MAX_PENDING} intro requests pending. Wait for the curator to review them.` };

  const { error } = await createAdminClient().from("matches")
    .update({ status: "requested", requested_at: new Date().toISOString(), admin_note: null }).eq("id", matchId).eq("status", "suggested");
  if (error) return { error: "Could not request intro" };
  revalidatePath(`/company/${m.company_id}/matches`);
  return {};
}
