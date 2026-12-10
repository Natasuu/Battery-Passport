"use client";

// Browser side of the AI features. Every call uses the live API when the server has a key,
// and falls back to a demo answer when it hasn't, so the pitch never breaks.
import { useEffect, useState } from "react";
import { FIELD_BY_KEY, type Value } from "../fields";
import { SAMPLE_PREFILL } from "../samples";
import { MOCK_SAMPLE_DOCS, ROLE_ACCESS, OWNER_LABEL, ownerOf, showValue, type ExtractDoc, type Role } from "../mobile";

export type AiStatus = { live: boolean; model: string };

let statusPromise: Promise<AiStatus> | null = null;
export function getAiStatus(): Promise<AiStatus> {
  statusPromise ??= fetch("/api/ai/status")
    .then((r) => r.json() as Promise<AiStatus>)
    .catch(() => ({ live: false, model: "demo" }));
  return statusPromise;
}

export function useAiStatus(): AiStatus | null {
  const [s, setS] = useState<AiStatus | null>(null);
  useEffect(() => {
    let on = true;
    getAiStatus().then((x) => on && setS(x));
    return () => {
      on = false;
    };
  }, []);
  return s;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: string }).error || `Request failed (${r.status})`);
  return j as T;
}

/* ---------------- Files ---------------- */

export type DocFile = { name: string; mediaType: string; data: string; preview?: string; sample?: boolean };

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(blob);
  });
}

/** Photos are scaled down to 1600 px JPEG before upload; PDFs go as they are. */
export async function fileToDoc(file: Blob, name: string, sample = false): Promise<DocFile> {
  if (file.type === "application/pdf") {
    const url = await readAsDataUrl(file);
    return { name, mediaType: "application/pdf", data: url.split(",")[1], sample };
  }
  const url = await readAsDataUrl(file);
  const img = new Image();
  img.src = url;
  await img.decode();
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const jpeg = c.toDataURL("image/jpeg", 0.85);
  return { name, mediaType: "image/jpeg", data: jpeg.split(",")[1], preview: jpeg, sample };
}

/* ---------------- Form filling + Detective ---------------- */

export async function extractDoc(doc: DocFile): Promise<ExtractDoc> {
  const { live } = await getAiStatus();
  if (live) return post<ExtractDoc>("/api/ai/extract", { name: doc.name, mediaType: doc.mediaType, data: doc.data });
  await wait(900 + Math.random() * 900);
  const sample = MOCK_SAMPLE_DOCS.find((d) => d.name === doc.name);
  if (sample) return sample;
  // Any other upload in demo mode: the e-bike datasheet prefill.
  return {
    name: doc.name,
    docTitle: "Datasheet (demo)",
    docDate: "2026-11-01",
    fields: [
      { key: "_category", value: "LMT", source: "demo" },
      { key: "_energyKwh", value: "0.5", source: "demo" },
      { key: "_massKg", value: "2.7", source: "demo" },
      ...Object.entries(SAMPLE_PREFILL.values).map(([key, v]) => ({
        key,
        value: Array.isArray(v) ? v.join(", ") : String(v),
        source: SAMPLE_PREFILL.sources[key] ?? "demo",
      })),
    ],
  };
}

/* ---------------- Talking QR ---------------- */

export async function askBattery(
  input: { role: Role; question: string; name: string; category?: string | null; values: Record<string, Value> },
  onText: (full: string) => void,
): Promise<string> {
  const { live } = await getAiStatus();
  if (!live) {
    const text = mockAnswer(input);
    let shown = "";
    for (const word of text.split(" ")) {
      shown += (shown ? " " : "") + word;
      onText(shown);
      await wait(35);
    }
    return text;
  }
  const r = await fetch("/api/ai/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
  if (!r.ok || !r.body) {
    const j = await r.json().catch(() => ({}));
    throw new Error((j as { error?: string }).error || "Request failed");
  }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let full = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    full += dec.decode(value, { stream: true });
    onText(full);
  }
  return full;
}

/* ---------------- Home assistant ---------------- */

export type AssistantPassport = {
  id: string;
  name: string;
  category: string | null;
  status: string;
  readyPct: number;
  gaps: string[];
  toReview: number;
  conflicts: string[];
};

export type AssistantInput = {
  question: string;
  history?: { who: "me" | "ai"; text: string }[];
  passports: AssistantPassport[];
  daysLeft: number;
};

export async function askAssistant(input: AssistantInput, onText: (full: string) => void): Promise<string> {
  const { live } = await getAiStatus();
  if (!live) {
    const worst = [...input.passports].sort((a, b) => a.readyPct - b.readyPct)[0];
    const best = [...input.passports].sort((a, b) => b.readyPct - a.readyPct)[0];
    const text = /need|brauch|kwh|portable|scope/i.test(input.question)
      ? "EV, LMT and industrial batteries above 2 kWh need a passport from 18 Feb 2027. Portable and starter batteries don't. Not legal advice."
      : best
        ? `${best.name} is closest at ${best.readyPct}%. ${worst && worst !== best ? `${worst.name} needs the most work: ${worst.gaps.length} gaps.` : ""} You have ${input.daysLeft} days left.`
        : "You have no passports yet. Snap a datasheet to start one.";
    let shown = "";
    for (const word of text.split(" ")) {
      shown += (shown ? " " : "") + word;
      onText(shown);
      await wait(35);
    }
    return text;
  }
  return streamPost("/api/ai/assistant", input, onText);
}

async function streamPost(url: string, body: unknown, onText: (full: string) => void): Promise<string> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok || !r.body) {
    const j = await r.json().catch(() => ({}));
    throw new Error((j as { error?: string }).error || "Request failed");
  }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let full = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    full += dec.decode(value, { stream: true });
    onText(full);
  }
  return full;
}

function mockAnswer({ role, question, values }: { role: Role; question: string; values: Record<string, Value> }): string {
  const q = question.toLowerCase();
  const see = (k: string) => (FIELD_BY_KEY[k] && ROLE_ACCESS[role].includes(FIELD_BY_KEY[k].visibility) ? values[k] : undefined);
  const val = (k: string) => (see(k) !== undefined ? showValue(FIELD_BY_KEY[k], see(k)) : undefined);
  if (/burn|fire|extinguish|brenn|feuer/.test(q) && val("extinguishingAgent"))
    return `Use ${String(val("extinguishingAgent")).toLowerCase()}, lots of it, to cool the battery. Keep your distance and stay upwind. ${val("hazardousSubstances") ? "The smoke can contain toxic gases." : ""}`.trim();
  if (/toxic|hazard|danger|gift/.test(q) && val("hazardousSubstances")) return `Yes, handle with care. ${val("hazardousSubstances")}`;
  if (/chemistry|made of|material|inside/.test(q)) {
    const c = val("detailedComposition") ?? val("batteryChemistry");
    if (c) return `${c}${val("criticalRawMaterials") ? ` Critical raw materials: ${val("criticalRawMaterials")}.` : ""}`;
  }
  if (/last|lifetime|cycles|life/.test(q) && (val("expectedLifetimeCycles") || val("expectedLifetimeYears")))
    return `It's designed for ${val("expectedLifetimeCycles") ?? "?"} charge cycles${val("expectedLifetimeYears") ? `, about ${val("expectedLifetimeYears")} years` : ""}.`;
  if (/return|recycl|dispose|collect/.test(q) && val("endOfLifeInfo")) return String(val("endOfLifeInfo"));
  if (/warranty/.test(q) && val("commercialWarrantyPeriod")) return `The commercial warranty is ${val("commercialWarrantyPeriod")}.`;
  if (/apart|dismantl|disassembl/.test(q) && val("dismantlingInformation")) return `The dismantling manual is in the passport: ${val("dismantlingInformation")}.`;
  if (/spare|part/.test(q) && val("sparePartReplacementDetails")) return String(val("sparePartReplacementDetails"));
  if (/safety/.test(q) && val("safetyMeasures")) return `Safety measures are documented: ${val("safetyMeasures")}.`;
  if (/resistance/.test(q) && val("internalPackResistance")) return `Initial internal resistance of the pack: ${val("internalPackResistance")}.`;
  return "Not in the passport. Please contact the manufacturer.";
}

/* ---------------- Junior mentor ---------------- */

export type MentorOut = { what: string; why: string; who: string; answer: string };

export async function mentor(key: string, category: string | null, question?: string): Promise<MentorOut> {
  const { live } = await getAiStatus();
  if (live) return post<MentorOut>("/api/ai/mentor", { key, category, question });
  await wait(700);
  const f = FIELD_BY_KEY[key];
  return {
    what: f?.hint ?? `The ${f?.label.toLowerCase() ?? "value"} of this battery${f?.unit ? `, in ${f.unit}` : ""}.`,
    why: "Buyers, recyclers and authorities rely on it to judge the battery before 18 Feb 2027.",
    who: `Ask the ${OWNER_LABEL[ownerOf(key)].toLowerCase()}. It's usually in the datasheet or test report.`,
    answer: question ? "Demo mode: add an API key to get a real answer here." : "",
  };
}

/* ---------------- Supplier chaser ---------------- */

export async function chaseDraft(input: { owner: string; battery: string; company: string; keys: string[] }) {
  const { live } = await getAiStatus();
  if (live) return post<{ subject: string; body: string }>("/api/ai/chase", { mode: "draft", ...input });
  await wait(900);
  const list = input.keys.map((k) => `• ${FIELD_BY_KEY[k]?.label}${FIELD_BY_KEY[k]?.unit ? ` (${FIELD_BY_KEY[k].unit})` : ""}`).join("\n");
  return {
    subject: `Battery passport data for ${input.battery}`,
    body: `Hello,\n\nfor the EU battery passport of ${input.battery} (due 18 Feb 2027) we still need:\n${list}\n\nCould you send each value with the document it comes from?\n\nThank you,\n${input.company}`,
  };
}

export async function chaseCheck(input: { owner: string; battery: string; keys: string[]; reply: string }) {
  const { live } = await getAiStatus();
  if (live) return post<{ found: { key: string; value: string }[]; missing: string[]; followUp: string }>("/api/ai/chase", { mode: "check", ...input });
  await wait(900);
  const found = input.keys.filter((k) => new RegExp(FIELD_BY_KEY[k]?.label.split(" ")[0] ?? "^$", "i").test(input.reply) && /\d/.test(input.reply));
  const missing = input.keys.filter((k) => !found.includes(k));
  return {
    found: found.map((k) => ({ key: k, value: "" })),
    missing,
    followUp: missing.length ? `Thanks for your reply. We still need: ${missing.map((k) => FIELD_BY_KEY[k]?.label).join(", ")}. Could you send these with their source documents?` : "",
  };
}
