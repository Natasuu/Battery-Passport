// Server-only helpers for the AI routes. The API key is read from the environment
// (.env.local, which git ignores) and never reaches the browser.
import Anthropic from "@anthropic-ai/sdk";

export const AI_MODEL = process.env.AI_MODEL || "claude-haiku-5-5";

export function aiEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

let client: Anthropic | null = null;
export function ai() {
  client ??= new Anthropic();
  return client;
}

export type UserContent = Anthropic.MessageParam["content"];

export class AiError extends Error {
  constructor(message: string, public status = 500) {
    super(message);
  }
}

/** One request that must come back as JSON matching `schema` (structured outputs). */
export async function jsonCall<T>(opts: { system: string; content: UserContent; schema: Record<string, unknown>; maxTokens?: number }): Promise<T> {
  const res = await ai().messages.create({
    model: AI_MODEL,
    max_tokens: opts.maxTokens ?? 8000,
    system: opts.system,
    output_config: { effort: "low", format: { type: "json_schema", schema: opts.schema } },
    messages: [{ role: "user", content: opts.content }],
  });
  if (res.stop_reason === "refusal") throw new AiError("The model declined this request.", 422);
  if (res.stop_reason === "max_tokens") throw new AiError("The answer was too long. Try fewer pages.", 502);
  const text = res.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") throw new AiError("Empty answer from the model.", 502);
  return JSON.parse(text.text) as T;
}

/** Stream plain text back to the browser. */
export function textStream(opts: { system: string; content: UserContent; maxTokens?: number }): Response {
  const stream = ai().messages.stream({
    model: AI_MODEL,
    max_tokens: opts.maxTokens ?? 2000,
    system: opts.system,
    output_config: { effort: "low" },
    messages: [{ role: "user", content: opts.content }],
  });
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal") controller.enqueue(encoder.encode("I can't answer that one. Please contact the manufacturer."));
      } catch (e) {
        controller.enqueue(encoder.encode(`\n[${errorText(e)}]`));
      } finally {
        controller.close();
      }
    },
    cancel() {
      stream.abort();
    },
  });
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}

function errorText(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return "The API key was rejected. Check .env.local.";
  if (e instanceof Anthropic.RateLimitError) return "Rate limited. Try again in a moment.";
  if (e instanceof Anthropic.APIError) return `AI error ${e.status ?? ""}`.trim();
  if (e instanceof AiError) return e.message;
  return "AI request failed.";
}

export function errorResponse(e: unknown): Response {
  const status =
    e instanceof Anthropic.AuthenticationError ? 401 : e instanceof Anthropic.RateLimitError ? 429 : e instanceof Anthropic.APIError ? (e.status ?? 502) : e instanceof AiError ? e.status : 500;
  if (!(e instanceof AiError)) console.error("[ai]", e instanceof Error ? e.message : e);
  return Response.json({ error: errorText(e) }, { status });
}

export function notConfigured(): Response {
  return Response.json({ error: "AI is not configured. Add ANTHROPIC_API_KEY to .env.local." }, { status: 503 });
}
