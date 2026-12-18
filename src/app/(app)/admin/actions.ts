"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildBrief } from "@/lib/matching/brief";

const id = z.string().uuid();

export async function approveIntro(matchId: string): Promise<{ error?: string }> {
  await requireRole(["admin"]);
  if (!id.safeParse(matchId).success) return { error: "Invalid request" };
  const admin = createAdminClient();
  const { data: m } = await admin.from("matches").select("id, company_id, status, fit_score, rationale").eq("id", matchId).maybeSingle();
  if (!m || m.status !== "requested") return { error: "This request is no longer pending." };
  try {
    const brief = await buildBrief(admin, m.company_id, m);
    const { error } = await admin.from("matches").update({ status: "introduced", brief_json: brief, decided_at: new Date().toISOString() })
      .eq("id", matchId).eq("status", "requested");
    if (error) throw error;
  } catch { return { error: "Could not build the deal brief." }; }
  revalidatePath("/admin");
  return {};
}

export async function declineIntro(matchId: string, note: string): Promise<{ error?: string }> {
  await requireRole(["admin"]);
  const n = z.string().trim().min(5, "Add a short note for the founder").max(500).safeParse(note);
  if (!id.safeParse(matchId).success || !n.success) return { error: n.success ? "Invalid request" : n.error.issues[0].message };
  const { error } = await createAdminClient().from("matches")
    .update({ status: "suggested", admin_note: n.data, requested_at: null }).eq("id", matchId).eq("status", "requested");
  if (error) return { error: "Could not decline" };
  revalidatePath("/admin");
  return {};
}
