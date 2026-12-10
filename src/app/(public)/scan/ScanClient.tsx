"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, ImageUp, Mic, Search, ScanLine, X } from "lucide-react";
import { loadPassports, type Viewer } from "@/lib/passportDb";
import { usePassports } from "@/lib/store";
import { SAMPLE_BATTERIES } from "@/lib/samples";
import { useClientValue } from "@/lib/useClient";
import { Badge, Card, Soon, cx } from "@/components/ui";

const ROLES: { id: Viewer; label: string; help: string }[] = [
  { id: "public", label: "Public", help: "What anyone sees after scanning the QR code." },
  { id: "legitimate", label: "Repairer / recycler", help: "Adds composition, dismantling and safety data." },
  { id: "authority", label: "Authority", help: "Adds test reports." },
];

type Hit = { id: string; name: string; sub: string; chemistry?: string; energy?: string; status: string; live: boolean };

/** A QR code holds a passport URL; typed or spoken input is the ID or a name. */
function toTerm(raw: string) {
  const m = raw.match(/\/passport\/([^/?#\s]+)/);
  return decodeURIComponent(m ? m[1] : raw).trim().toLowerCase();
}

function decodeQr(source: CanvasImageSource, w: number, h: number): string | null {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, w, h);
  return jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data ?? null;
}

type Recognition = { start(): void; stop(): void; lang: string; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
type RecognitionCtor = new () => Recognition;

export function ScanClient() {
  const params = useSearchParams();
  const asParam = params.get("as");
  const [role, setRole] = useState<Viewer>(ROLES.some((r) => r.id === asParam) ? (asParam as Viewer) : "public");
  const [q, setQ] = useState(params.get("q") ?? "");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [searched, setSearched] = useState("");
  const [notice, setNotice] = useState("");
  const local = usePassports();

  async function lookup(raw: string) {
    const term = toTerm(raw);
    setSearched(raw.trim());
    if (!term) return setHits(null);
    const out: Hit[] = [];
    const seen = new Set<string>();
    const add = (h: Hit) => {
      if (!seen.has(h.id)) {
        seen.add(h.id);
        out.push(h);
      }
    };
    const matches = (...f: unknown[]) => f.some((x) => String(x ?? "").toLowerCase().includes(term));
    const fromServer = await loadPassports(role === "public" ? "public" : role).catch(() => null);
    const published = fromServer ?? local.filter((p) => p.status === "published");
    for (const p of published) {
      if (p.id.toLowerCase() === term || matches(p.name, p.values.modelIdentifier)) {
        add({
          id: p.id,
          name: p.name,
          sub: String(p.values.manufacturerName ?? "Published passport"),
          chemistry: p.values.batteryChemistry ? String(p.values.batteryChemistry) : undefined,
          energy: p.scope.energyKwh ? `${p.scope.energyKwh} kWh` : undefined,
          status: "Published passport",
          live: true,
        });
      }
    }
    for (const b of SAMPLE_BATTERIES) {
      if (b.id.toLowerCase() === term || matches(b.name, b.usedIn, b.supplier)) {
        add({ id: b.id, name: b.name, sub: `${b.supplier} · ${b.country}`, chemistry: b.chemistry, energy: `${b.energyKwh} kWh`, status: b.needsPassport ? `Sample battery · ${b.readiness}% ready` : "Sample battery · no passport needed", live: false });
      }
    }
    setHits(out.slice(0, 5));
  }

  // Deep link from the landing page: /scan?q=...
  const initial = useRef(params.get("q"));
  useEffect(() => {
    if (initial.current) void lookup(initial.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- voice ----------
  const speechOk = useClientValue(() => "SpeechRecognition" in window || "webkitSpeechRecognition" in window, false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<Recognition | null>(null);
  function toggleVoice() {
    if (listening) return recRef.current?.stop();
    const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "en-GB";
    rec.onresult = (e) => {
      const said = e.results[0][0].transcript;
      setQ(said);
      void lookup(said);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => {
      setListening(false);
      setNotice("Couldn't hear that. Check the microphone permission, or type instead.");
    };
    recRef.current = rec;
    setNotice("");
    setListening(true);
    rec.start();
  }

  // ---------- camera ----------
  const [camOn, setCamOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamOn(false);
  }
  async function startCamera() {
    setNotice("");
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      setCamOn(true);
    } catch {
      setNotice("Camera isn't available. Allow camera access, or upload a photo instead.");
    }
  }
  function found(text: string) {
    stopCamera();
    setQ(text);
    void lookup(text);
  }
  useEffect(() => {
    if (!camOn) return;
    const v = videoRef.current;
    if (!v || !streamRef.current) return;
    v.srcObject = streamRef.current;
    void v.play();
    let raf = 0;
    const tick = () => {
      if (v.videoWidth) {
        const text = decodeQr(v, v.videoWidth, v.videoHeight);
        if (text) return found(text);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camOn]);
  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  function snapshot() {
    const v = videoRef.current;
    if (!v?.videoWidth) return;
    const text = decodeQr(v, v.videoWidth, v.videoHeight);
    if (text) return found(text);
    setNotice("No QR code in that photo. Reading the label text is planned. Try the QR code, or type the model.");
  }
  async function onFile(file: File | undefined) {
    if (!file) return;
    setNotice("");
    const img = await createImageBitmap(file);
    const text = decodeQr(img, img.width, img.height);
    if (text) return found(text);
    setNotice("No QR code found in that image. Reading the label text is planned. Try the QR code, or type the model.");
  }

  const roleHelp = ROLES.find((r) => r.id === role)?.help;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-semibold leading-tight text-am-950 sm:text-[28px]">Quick scan</h1>
        <p className="mt-2 max-w-2xl text-[14.5px] leading-relaxed text-am-600">Look up a battery without logging in. Type it, say it, or point the camera at its QR code.</p>
      </div>

      <div role="group" aria-label="Look up as" className="flex flex-wrap items-center gap-2">
        <span className="text-[12.5px] text-am-500">Look up as</span>
        <div className="flex max-w-full overflow-x-auto rounded-lg border border-am-200 bg-white p-0.5">
          {ROLES.map((r) => (
            <button
              key={r.id}
              onClick={() => setRole(r.id)}
              aria-pressed={role === r.id}
              className={cx("h-8 shrink-0 whitespace-nowrap rounded-md px-2.5 text-[12.5px] transition-all sm:h-7", role === r.id ? "bg-am-100 font-medium text-am-950 ring-1 ring-am-200" : "text-am-500 hover:text-am-800")}
            >
              {r.label}
            </button>
          ))}
        </div>
        <span className="text-[12px] text-am-500">{roleHelp}</span>
      </div>

      <Card className="p-4 sm:p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void lookup(q);
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <label className="flex h-11 min-w-0 items-center gap-2 sm:flex-1 rounded-lg border border-am-200 bg-white px-3 focus-within:border-am-400 focus-within:ring-2 focus-within:ring-am-200">
            <Search className="size-4 shrink-0 text-am-400" strokeWidth={1.75} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Passport ID, model or battery name"
              placeholder="Passport ID, model or battery name"
              className="w-full min-w-0 bg-transparent text-[14px] outline-none placeholder:text-am-400"
            />
          </label>
          <div className="flex gap-2" id="speak">
            <button className="h-11 flex-1 rounded-lg bg-am-900 px-4 text-[13px] font-medium text-white transition-colors hover:bg-am-700 sm:flex-none">Look up</button>
            <button
              type="button"
              onClick={toggleVoice}
              disabled={!speechOk}
              title={speechOk ? "Say the model or passport ID" : "Voice input isn't supported in this browser. Try Chrome or Safari."}
              aria-pressed={listening}
              className={cx(
                "inline-flex h-11 items-center gap-1.5 rounded-lg border px-3 text-[13px] transition-colors disabled:opacity-40",
                listening ? "border-am-800 bg-am-900 text-white" : "border-am-200 bg-white text-am-800 hover:border-am-300 hover:bg-am-50"
              )}
            >
              <Mic className="size-4" strokeWidth={1.75} /> {listening ? "Listening…" : "Speak"}
            </button>
          </div>
        </form>

        <div id="camera" className="mt-4 border-t border-am-100 pt-4">
          {camOn ? (
            <div className="space-y-3">
              <div className="relative overflow-hidden rounded-lg bg-am-950">
                <video ref={videoRef} muted playsInline className="mx-auto max-h-[320px] w-full object-cover" />
                <div className="pointer-events-none absolute inset-0 grid place-items-center">
                  <div className="size-44 rounded-2xl border-2 border-white/70" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <p className="flex-1 text-[12.5px] text-am-500">Hold the QR code inside the frame. It scans on its own.</p>
                <button onClick={snapshot} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-am-200 bg-white px-3 text-[13px] text-am-800 hover:bg-am-50">
                  <Camera className="size-3.5" /> Take photo
                </button>
                <button onClick={stopCamera} className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[13px] text-am-600 hover:bg-am-100" aria-label="Close camera">
                  <X className="size-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={startCamera} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-am-200 bg-white px-3 text-[13px] text-am-800 hover:border-am-300 hover:bg-am-50">
                <ScanLine className="size-4" strokeWidth={1.75} /> Scan a QR code
              </button>
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-am-200 bg-white px-3 text-[13px] text-am-800 hover:border-am-300 hover:bg-am-50 focus-within:outline-2 focus-within:outline-am-500">
                <ImageUp className="size-4" strokeWidth={1.75} /> Upload a photo
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
              </label>
              <span className="inline-flex items-center gap-1.5 text-[12.5px] text-am-500">
                Recognise a battery from its label <Soon />
              </span>
            </div>
          )}
        </div>
        {notice && (
          <p role="status" className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-[12.5px] text-warn">
            {notice}
          </p>
        )}
      </Card>

      {hits && (
        <section aria-live="polite">
          <h2 className="mb-2 text-[13px] font-medium text-am-500">
            {hits.length ? `${hits.length} match${hits.length > 1 ? "es" : ""} for “${searched}”` : `Nothing found for “${searched}”`}
          </h2>
          {hits.length === 0 ? (
            <Card className="px-6 py-10 text-center text-[13px] text-am-500">Check the ID on the battery label, or try the model name.</Card>
          ) : (
            <div className="space-y-2">
              {hits.map((h) => (
                <Card key={h.id} className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-am-950">{h.name}</div>
                    <div className="text-[12.5px] text-am-500">
                      {h.sub} · {h.id}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Badge tone={h.live ? "ok" : "neutral"}>{h.status}</Badge>
                      {h.chemistry && <Badge>{h.chemistry}</Badge>}
                      {h.energy && <Badge>{h.energy}</Badge>}
                    </div>
                  </div>
                  {h.live ? (
                    <Link href={`/passport/${encodeURIComponent(h.id)}?as=${role}`} className="inline-flex h-8 items-center rounded-lg bg-am-900 px-3 text-[13px] font-medium text-white hover:bg-am-700">
                      Open passport
                    </Link>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[12.5px] text-am-500">
                      No passport page yet <Soon />
                    </span>
                  )}
                </Card>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
