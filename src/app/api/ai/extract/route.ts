// AI form filling: read one document (PDF or photo) and return passport fields,
// each with a short source. Called once per document so the Detective can compare them.
import { ALL_FIELDS } from "@/lib/fields";
import { AiError, aiEnabled, errorResponse, jsonCall, notConfigured, type UserContent } from "@/lib/ai/server";

const SCOPE_KEYS = [
  { key: "_category", label: "Battery category: one of EV, LMT, Industrial, Portable, SLI" },
  { key: "_energyKwh", label: "Battery energy in kWh (number)" },
  { key: "_massKg", label: "Battery mass in kg (number)" },
];

const FIELD_LIST = [
  ...SCOPE_KEYS.map((s) => `${s.key}: ${s.label}`),
  ...ALL_FIELDS.filter((f) => f.type !== "file").map((f) => {
    const bits = [f.label, f.unit ? `unit ${f.unit}` : "", f.options ? `one of: ${f.options.join(" | ")}` : "", f.type === "boolean" ? "true or false" : "", f.type === "month" ? "YYYY-MM" : ""];
    return `${f.key}: ${bits.filter(Boolean).join(", ")}`;
  }),
].join("\n");

const KEYS = [...SCOPE_KEYS.map((s) => s.key), ...ALL_FIELDS.filter((f) => f.type !== "file").map((f) => f.key)];

const SCHEMA = {
  type: "object",
  properties: {
    docTitle: { type: "string" },
    docDate: { type: "string", description: "Document date as YYYY-MM-DD, or empty" },
    fields: {
      type: "array",
      items: {
        type: "object",
        properties: {
          key: { type: "string", enum: KEYS },
          value: { type: "string" },
          source: { type: "string", description: "Page and a few words quoted from the document, e.g. p.2 · \"Rated capacity 210 Ah\"" },
        },
        required: ["key", "value", "source"],
        additionalProperties: false,
      },
    },
  },
  required: ["docTitle", "docDate", "fields"],
  additionalProperties: false,
};

const SYSTEM = `You read battery documents (datasheets, safety data sheets, labels, declarations) and extract data for the EU battery passport (Regulation (EU) 2023/1542).
Return only values that are stated in the document. Never guess, infer or calculate.
Convert to the unit given in the field list (kW to W, mOhm stays mOhm, years of warranty to months).
For number fields give the number only. For choice fields use one of the listed options exactly.
For criticalRawMaterials list the elements found in the composition, comma separated.
Keep text values short (one or two sentences).

Fields:
${FIELD_LIST}`;

type In = { name: string; mediaType: string; data: string };

export async function POST(req: Request) {
  if (!aiEnabled()) return notConfigured();
  try {
    const file = (await req.json()) as In;
    if (!file?.data || !file.mediaType) throw new AiError("No document received.", 400);

    let block: Exclude<UserContent, string>[number];
    if (file.mediaType === "application/pdf") {
      block = { type: "document", source: { type: "base64", media_type: "application/pdf", data: file.data } };
    } else if (["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.mediaType)) {
      block = { type: "image", source: { type: "base64", media_type: file.mediaType as "image/jpeg", data: file.data } };
    } else {
      throw new AiError("Use a PDF or a photo.", 400);
    }

    const out = await jsonCall<{ docTitle: string; docDate: string; fields: { key: string; value: string; source: string }[] }>({
      system: SYSTEM,
      content: [block, { type: "text", text: `Document file name: ${file.name}. Extract the passport fields.` }],
      schema: SCHEMA,
    });
    return Response.json({ name: file.name, ...out });
  } catch (e) {
    return errorResponse(e);
  }
}
