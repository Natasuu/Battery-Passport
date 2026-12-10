// Home screen assistant: questions about the user's own passports and the basics of the rule.
// Gets a short summary of each passport (no full values), so answers stay quick and cheap.
import type { AssistantInput as In } from "@/lib/ai/client";
import { AiError, aiEnabled, errorResponse, notConfigured, textStream } from "@/lib/ai/server";

const RULES = `Facts about the EU Batteries Regulation (EU) 2023/1542 you may use:
- From 18 February 2027 every EV battery, LMT battery (e-bikes, e-scooters, e-mopeds; sealed, 25 kg or less) and industrial battery above 2 kWh placed on the EU market needs a digital battery passport (Art. 77). Portable and starter (SLI) batteries do not.
- The passport belongs to the economic operator that places the battery on the EU market. For batteries made outside the EU that is the EU importer, not the factory. The importer can authorise the supplier in writing to fill it in, but stays responsible.
- Access (Art. 77(2), Annex XIII): public data (identity, chemistry, capacity, hazardous substances, extinguishing agent, critical raw materials, voltages, power, efficiency, labels, declaration of conformity, end-of-life info); legitimate interest and authorities (detailed composition, part numbers, dismantling, safety measures, state of health); authorities only (test reports).
- The act naming exactly who has legitimate interest is still pending.`;

export async function POST(req: Request) {
  if (!aiEnabled()) return notConfigured();
  try {
    const body = (await req.json()) as In;
    if (!body.question?.trim()) throw new AiError("Missing question.", 400);

    const fleet = (body.passports ?? [])
      .slice(0, 30)
      .map(
        (p) =>
          `- ${p.name} [${p.category ?? "category not set"}, ${p.status}, ${p.readyPct}% ready, ${p.toReview} AI values to review]` +
          (p.conflicts.length ? `\n  Documents disagree on: ${p.conflicts.join(", ")}` : "") +
          (p.gaps.length ? `\n  Missing: ${p.gaps.slice(0, 15).join(", ")}${p.gaps.length > 15 ? ` and ${p.gaps.length - 15} more` : ""}` : "")
      )
      .join("\n");

    const system = `You are the assistant in a battery passport app for an EU company that places batteries on the market.
Answer in at most 4 short sentences, plain language, in the language of the question. Use battery names exactly as written below.
Answer from the passports and the facts below. If they don't answer the question, say so briefly. Never invent values.
When you interpret the regulation, end with "Not legal advice."

${RULES}

Days until 18 Feb 2027: ${body.daysLeft}

The company's passports:
${fleet || "(none yet)"}`;

    const history = (body.history ?? [])
      .slice(-6)
      .map((m) => `${m.who === "me" ? "User" : "Assistant"}: ${m.text.slice(0, 600)}`)
      .join("\n");
    const content = history ? `Earlier in this chat:\n${history}\n\nQuestion: ${body.question.slice(0, 500)}` : body.question.slice(0, 500);

    return textStream({ system, content, maxTokens: 1500 });
  } catch (e) {
    return errorResponse(e);
  }
}
