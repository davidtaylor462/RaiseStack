"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const input = z.object({
  matchId: z.string().uuid(),
  decision: z.enum(["accept", "pass"]),
  feedback: z.string().trim().max(2000),
});

export async function respondToBrief(raw: z.infer<typeof input>): Promise<{ error?: string }> {
  const { user } = await requireRole(["investor"]);
  const p = input.safeParse(raw);
  if (!p.success) return { error: "Invalid request" };
  if (p.data.decision === "pass" && p.data.feedback.length < 10) return { error: "Passing requires brief feedback (10+ characters). Founders rely on it." };

  const admin = createAdminClient();
  const { data: m } = await admin.from("matches").select("id, status, capital_providers(owner_user_id)").eq("id", p.data.matchId).maybeSingle();
  const prov = Array.isArray(m?.capital_providers) ? m?.capital_providers[0] : m?.capital_providers;
  if (!m || (prov as { owner_user_id: string | null } | null)?.owner_user_id !== user.id) return { error: "Not found" };
  if (m.status !== "introduced") return { error: "This brief has already been answered." };

  const { error } = await admin.from("matches").update({
    status: p.data.decision === "accept" ? "in_diligence" : "passed",
    investor_feedback: p.data.feedback || null, decided_at: new Date().toISOString(),
  }).eq("id", m.id).eq("status", "introduced");
  if (error) return { error: "Could not save your response" };
  revalidatePath("/investor");
  return {};
}
