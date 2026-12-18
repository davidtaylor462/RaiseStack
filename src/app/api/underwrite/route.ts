import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { runUnderwriting } from "@/lib/ai/pipeline";

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = z.object({ companyId: z.string().uuid() }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { companyId } = body.data;

  // RLS: returns nothing unless the caller owns the company (or is admin).
  const { data: company } = await supabase.from("companies").select("id").eq("id", companyId).maybeSingle();
  if (!company) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: "AI is not configured" }, { status: 503 });

  // Cost guard: one run per minute per company.
  const { data: last } = await createAdminClient().from("underwriting_reports").select("created_at")
    .eq("company_id", companyId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (last && Date.now() - new Date(last.created_at).getTime() < 60_000)
    return NextResponse.json({ error: "Please wait a minute before re-running." }, { status: 429 });

  try {
    return NextResponse.json(await runUnderwriting(supabase, companyId));
  } catch (e) {
    console.error("underwriting failed", e);
    return NextResponse.json({ error: "Underwriting failed. Check your documents and try again." }, { status: 502 });
  }
}
