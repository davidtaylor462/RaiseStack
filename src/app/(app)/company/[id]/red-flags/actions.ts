"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const input = z.object({ reportId: z.string().uuid(), flagId: z.string().min(1).max(80), done: z.boolean() });

// Founders can't write reports directly (RLS); verify ownership, then update only the checklist.
export async function toggleChecklist(raw: z.infer<typeof input>) {
  const p = input.safeParse(raw);
  if (!p.success) return { ok: false };
  const supabase = await createClient();
  const { data: r } = await supabase.from("underwriting_reports")
    .select("id, checklist_state_json, red_flags_json").eq("id", p.data.reportId).maybeSingle();
  if (!r) return { ok: false };
  const valid = (r.red_flags_json as { id: string }[]).some((f) => f.id === p.data.flagId);
  if (!valid) return { ok: false };

  const state = { ...(r.checklist_state_json as Record<string, boolean>), [p.data.flagId]: p.data.done };
  const { error } = await createAdminClient().from("underwriting_reports").update({ checklist_state_json: state }).eq("id", r.id);
  return { ok: !error };
}
