import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { endSession, type SessionRow } from "@/lib/ai/simulator";

export const maxDuration = 120;

export async function POST(_: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!z.string().uuid().safeParse(sessionId).success) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: "AI is not configured" }, { status: 503 });

  const { data: session } = await supabase.from("simulator_sessions")
    .select("id, company_id, provider_id, report_id, persona, ended_at").eq("id", sessionId).maybeSingle();
  if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (session.ended_at) return NextResponse.json({ error: "Already ended." }, { status: 409 });

  try {
    return NextResponse.json(await endSession(supabase, session as SessionRow));
  } catch (e) {
    if (e instanceof Error && e.message === "TOO_SHORT") return NextResponse.json({ error: "Answer at least two questions before ending the meeting." }, { status: 400 });
    console.error("debrief failed", e);
    return NextResponse.json({ error: "Could not generate the debrief. Try again." }, { status: 502 });
  }
}
