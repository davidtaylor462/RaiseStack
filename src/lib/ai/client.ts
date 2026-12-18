import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

export const MODELS = {
  fast: "claude-sonnet-5-5", // parsing, normalization, simulator chat
  deep: "claude-opus-5-5", // IC memo, red flags, capital stack
} as const;

let _client: Anthropic | null = null;
export const anthropic = () => (_client ??= new Anthropic());

/** Forces a single tool call and validates its input with zod; retries once on invalid output. */
export async function callTool<S extends z.ZodType>(opts: {
  model: string; system: string; user: string; toolName: string; toolDescription: string;
  schema: S; maxTokens?: number;
}): Promise<z.infer<S>> {
  const input_schema = z.toJSONSchema(opts.schema) as Record<string, unknown>;
  delete input_schema.$schema;

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await anthropic().messages.create({
      model: opts.model,
      max_tokens: opts.maxTokens ?? 8000,
      system: opts.system,
      tools: [{ name: opts.toolName, description: opts.toolDescription, input_schema: input_schema as Anthropic.Tool.InputSchema }],
      tool_choice: { type: "tool", name: opts.toolName },
      messages: [{ role: "user", content: opts.user }],
    });
    const block = res.content.find((b) => b.type === "tool_use");
    if (!block || block.type !== "tool_use") { lastErr = new Error("No tool call returned"); continue; }
    const parsed = opts.schema.safeParse(block.input);
    if (parsed.success) return parsed.data;
    lastErr = parsed.error;
  }
  throw new Error(`Model output failed validation: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`);
}
