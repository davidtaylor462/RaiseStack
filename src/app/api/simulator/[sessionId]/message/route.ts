import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { anthropic, MODELS } from "@/lib/ai/client";
import { simulatorSystem } from "@/lib/ai/prompts/simulator";
import { loadSimulatorContext, SIM_LIMITS, type SessionRow } from "@/lib/ai/simulator";

export const maxDuration = 120;

const body = z.object({ content: z.string().max(SIM_LIMITS.maxMessageChars) });

export async function POST(req: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!z.string().uuid().safeParse(sessionId).success) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: `Messages are limited to ${SIM_LIMITS.maxMessageChars} characters.` }, { status: 400 });
  const content = parsed.data.content.trim();
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: "AI is not configured" }, { status: 503 });

  // RLS: only the owner's sessions are visible.
  const { data: session } = await supabase.from("simulator_sessions")
    .select("id, company_id, provider_id, report_id, persona, ended_at").eq("id", sessionId).maybeSingle();
  if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const s = session as SessionRow;
  if (s.ended_at) return NextResponse.json({ error: "This meeting has ended." }, { status: 409 });

  const { data: history } = await supabase.from("simulator_messages").select("role, content").eq("session_id", s.id).order("seq");
  const past = history ?? [];
  const userTurns = past.filter((m) => m.role === "user").length;
  const isBegin = past.length === 0;

  if (isBegin && content) return NextResponse.json({ error: "Start the meeting first." }, { status: 400 });
  if (!isBegin && !content) return NextResponse.json({ error: "Message is empty." }, { status: 400 });
  if (past.length > 0 && past[past.length - 1].role === "user") return NextResponse.json({ error: "Waiting for the investor to reply." }, { status: 409 });
  if (userTurns >= SIM_LIMITS.maxUserTurns) return NextResponse.json({ error: "Turn limit reached. End the meeting to get your debrief." }, { status: 429 });

  let system: string;
  try {
    system = simulatorSystem(await loadSimulatorContext(supabase, s));
  } catch {
    return NextResponse.json({ error: "Run underwriting first." }, { status: 400 });
  }

  const admin = createAdminClient();
  let userMsgId: string | null = null;
  if (content) {
    const { data: ins } = await admin.from("simulator_messages").insert({ session_id: s.id, role: "user", content }).select("id").single();
    userMsgId = ins?.id ?? null;
  }

  const recent = [...past, ...(content ? [{ role: "user", content }] : [])].slice(-SIM_LIMITS.historyMessages);
  // The API requires the first message to be from the user.
  const messages = recent[0]?.role === "assistant" ? recent.slice(1) : recent;
  const turns = (messages.length ? messages : [{ role: "user", content: "(The founder has just joined the call. Begin the meeting.)" }])
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content as string }));

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let full = "";
      try {
        const llm = anthropic().messages.stream({
          model: MODELS.fast, max_tokens: 500,
          system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
          messages: turns,
        });
        for await (const ev of llm) {
          if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") {
            full += ev.delta.text;
            controller.enqueue(encoder.encode(ev.delta.text));
          }
        }
      } catch (e) {
        console.error("simulator stream failed", e);
        if (!full) controller.enqueue(encoder.encode("\n[The investor was disconnected. Send your message again.]"));
      } finally {
        // Persist whatever was produced so the transcript stays consistent. On a total failure the
        // user's message is rolled back so the founder can resend.
        if (full.trim()) await admin.from("simulator_messages").insert({ session_id: s.id, role: "assistant", content: full.trim() });
        else if (userMsgId) await admin.from("simulator_messages").delete().eq("id", userMsgId);
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
