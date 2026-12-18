import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateMatches } from "@/lib/ai/matching";

export const maxDuration = 120;

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = z.object({ companyId: z.string().uuid() }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { companyId } = body.data;

  const { data: company } = await supabase.from("companies").select("id").eq("id", companyId).maybeSingle();
  if (!company) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: "AI is not configured" }, { status: 503 });

  const { data: last } = await createAdminClient().from("matches").select("scored_at")
    .eq("company_id", companyId).order("scored_at", { ascending: false }).limit(1).maybeSingle();
  if (last && Date.now() - new Date(last.scored_at).getTime() < 60_000)
    return NextResponse.json({ error: "Please wait a minute before re-running." }, { status: 429 });

  try {
    return NextResponse.json(await generateMatches(supabase, companyId));
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    if (m === "NO_REPORT") return NextResponse.json({ error: "Run underwriting first." }, { status: 400 });
    if (m === "NO_METRICS") return NextResponse.json({ error: "Add monthly burn and cash in Intake first." }, { status: 400 });
    console.error("matching failed", e);
    return NextResponse.json({ error: "Matching failed. Try again." }, { status: 502 });
  }
}
