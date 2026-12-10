// Junior mentor: explain one passport field (what, why, who to ask), or answer a question about it.
import { FIELD_BY_KEY, VISIBILITY_HELP } from "@/lib/fields";
import { OWNER_LABEL, ownerOf } from "@/lib/mobile";
import { AiError, aiEnabled, errorResponse, jsonCall, notConfigured } from "@/lib/ai/server";

const SCHEMA = {
  type: "object",
  properties: {
    what: { type: "string" },
    why: { type: "string" },
    who: { type: "string" },
    answer: { type: "string" },
  },
  required: ["what", "why", "who", "answer"],
  additionalProperties: false,
};

export async function POST(req: Request) {
  if (!aiEnabled()) return notConfigured();
  try {
    const { key, question, category } = (await req.json()) as { key: string; question?: string; category?: string | null };
    const f = FIELD_BY_KEY[key];
    if (!f) throw new AiError("Unknown field.", 400);

    const system = `You coach a junior engineer in their first week who is filling in an EU battery passport (Regulation (EU) 2023/1542, Annex XIII).
Be friendly and concrete. Each of what/why/who is ONE short sentence (max 20 words). No legal advice.
"who" names the person or document to ask (e.g. the test lab, the cell supplier, the safety data sheet).
"answer" replies to the junior's question in at most 3 short sentences, or is empty if there is no question.`;

    const facts = [
      `Field: ${f.label}${f.unit ? ` (${f.unit})` : ""}`,
      f.hint ? `Hint: ${f.hint}` : "",
      f.note ? `Note: ${f.note}` : "",
      `Who may see it: ${VISIBILITY_HELP[f.visibility]}`,
      `Usual owner of the data: ${OWNER_LABEL[ownerOf(key)]}`,
      category ? `Battery category: ${category}` : "",
      question ? `Junior's question: ${question.slice(0, 400)}` : "No question, just explain the field.",
    ]
      .filter(Boolean)
      .join("\n");

    const out = await jsonCall<{ what: string; why: string; who: string; answer: string }>({ system, content: facts, schema: SCHEMA, maxTokens: 2000 });
    return Response.json(out);
  } catch (e) {
    return errorResponse(e);
  }
}
