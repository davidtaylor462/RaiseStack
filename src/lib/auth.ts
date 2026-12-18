import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/types/db";

/** Server-side role gate for pages and actions. Redirects rather than throwing. */
export async function requireRole(roles: UserRole[]) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role, name").eq("id", user.id).single();
  if (!profile || !roles.includes(profile.role as UserRole)) redirect("/onboarding");
  return { user, profile: profile as { role: UserRole; name: string | null }, supabase };
}
