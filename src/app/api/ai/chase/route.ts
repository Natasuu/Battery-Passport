// Supplier chaser: draft one email for all missing fields of an owner, or check a reply.
import { FIELD_BY_KEY } from "@/lib/fields";
import { AiError, aiEnabled, errorResponse, jsonCall, notConfigured } from "@/lib/ai/server";

const DRAFT_SCHEMA = {
  type: "object",
  properties: { subject: { type: "string" }, body: { type: "string" } },
  required: ["subject", "body"],
  additionalProperties: false,
};

const CHECK_SCHEMA = {
  type: "object",
  properties: {
    found: {
      type: "array",
      items: {
        type: "object",
        properties: { key: { type: "string" }, value: { type: "string" } },
        required: ["key", "value"],
        additionalProperties: false,
      },
    },
    missing: { type: "array", items: { type: "string" } },
    followUp: { type: "string" },
  },
  required: ["found", "missing", "followUp"],
  additionalProperties: false,
};

type In =
  | { mode: "draft"; owner: string; battery: string; company: string; keys: string[] }
  | { mode: "check"; owner: string; battery: string; keys: string[]; reply: string };

export async function POST(req: Request) {
  if (!aiEnabled()) return notConfigured();
  try {
    const body = (await req.json()) as In;
    const fields = (body.keys ?? []).filter((k) => FIELD_BY_KEY[k]).map((k) => `${k}: ${FIELD_BY_KEY[k].label}${FIELD_BY_KEY[k].unit ? ` (${FIELD_BY_KEY[k].unit})` : ""}`);
    if (!fields.length) throw new AiError("No fields to ask for.", 400);

    if (body.mode === "draft") {
      const out = await jsonCall<{ subject: string; body: string }>({
        system: `You write short, polite B2B emails in English for an EU importer asking a ${body.owner.toLowerCase()} for battery passport data needed before 18 February 2027.
List each missing item as a bullet with its unit. Ask for the value and the document it comes from. Max 120 words. Sign as "${body.company}". No placeholders in brackets.`,
        content: `Battery: ${body.battery}\nMissing fields:\n${fields.join("\n")}`,
        schema: DRAFT_SCHEMA,
        maxTokens: 2000,
      });
      return Response.json(out);
    }

    if (!body.reply?.trim()) throw new AiError("Paste the reply first.", 400);
    const out = await jsonCall<{ found: { key: string; value: string }[]; missing: string[]; followUp: string }>({
      system: `You check a supplier's reply against a list of requested battery passport fields.
A field counts as found only if the reply gives a concrete value (a number with unit, a document name, or a clear statement). "Will send later" or vague text is not found.
Return found values by key, the keys still missing, and a short polite follow-up email (max 70 words) asking only for what is still missing. If nothing is missing, followUp is empty.`,
      content: `Requested fields:\n${fields.join("\n")}\n\nSupplier reply:\n${body.reply.slice(0, 4000)}`,
      schema: CHECK_SCHEMA,
      maxTokens: 2000,
    });
    return Response.json(out);
  } catch (e) {
    return errorResponse(e);
  }
}
