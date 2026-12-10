// Talking QR: answer a question about one battery, using only the data this role may see.
import { FIELD_BY_KEY, type Value } from "@/lib/fields";
import { ROLE_ACCESS, ROLE_LABEL, showValue, type Role } from "@/lib/mobile";
import { AiError, aiEnabled, errorResponse, notConfigured, textStream } from "@/lib/ai/server";

type In = { role: Role; question: string; name: string; category?: string | null; values: Record<string, Value> };

export async function POST(req: Request) {
  if (!aiEnabled()) return notConfigured();
  try {
    const body = (await req.json()) as In;
    const allowed = ROLE_ACCESS[body.role];
    if (!allowed || !body.question?.trim()) throw new AiError("Missing role or question.", 400);

    // The server filters again so a role never gets data above its access level.
    const lines = Object.entries(body.values ?? {})
      .filter(([k]) => FIELD_BY_KEY[k] && allowed.includes(FIELD_BY_KEY[k].visibility))
      .map(([k, v]) => `${FIELD_BY_KEY[k].label}: ${showValue(FIELD_BY_KEY[k], v)}`)
      .join("\n");

    const system = `You are the voice of one battery's EU digital passport, answering someone who scanned its QR code.
The person is a ${ROLE_LABEL[body.role].toLowerCase()}.
Answer only from the passport data below. If the data does not answer the question, reply exactly: "Not in the passport. Please contact the manufacturer."
Never guess. Use at most 3 short sentences in plain language, in the language the question is asked in.
For a firefighter, put the extinguishing agent and the main hazard first.

Battery: ${body.name}${body.category ? ` (${body.category})` : ""}
Passport data this person may see:
${lines || "(no data)"}`;

    return textStream({ system, content: body.question.slice(0, 500), maxTokens: 1500 });
  } catch (e) {
    return errorResponse(e);
  }
}
