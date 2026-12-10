"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, CameraOff, ChevronLeft, QrCode, ScanLine, ImageUp, RotateCcw } from "lucide-react";
import { usePassports } from "@/lib/store";
import { fileToDoc } from "@/lib/ai/client";
import { cx, Spark } from "./ui";

type Mode = "qr" | "label";
type CamState = "starting" | "live" | "blocked";

type Detector = { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> };
declare global {
  interface Window {
    BarcodeDetector?: new (o: { formats: string[] }) => Detector;
  }
}

export const PENDING_KEY = "bp.pendingDocs";

const CONSTRAINTS: MediaStreamConstraints = { video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false };

/** Plain reason why the camera did not start, so the person knows what to fix. */
function cameraProblem(e: unknown): string {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
    return `This address is not secure, so the browser hides the camera without asking. Open ${location.origin.replace("http:", "https:")}/m/scan and accept the certificate warning.`;
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Camera is blocked for this site. Tap the icon left of the address (aA or the lock), allow Camera, then tap Turn on camera.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera found on this device.";
  if (name === "NotReadableError") return "Another app is using the camera. Close it and tap Turn on camera.";
  return "The camera did not start. Tap Turn on camera, or take a photo instead.";
}

/** Read a QR code from a still photo (fallback when live video is not possible). */
async function qrFromImage(file: File): Promise<string | null> {
  const img = await createImageBitmap(file);
  if (window.BarcodeDetector) {
    const codes = await new window.BarcodeDetector({ formats: ["qr_code"] }).detect(img).catch(() => []);
    if (codes[0]) return codes[0].rawValue;
  }
  const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  return jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data ?? null;
}

export function Scan() {
  const router = useRouter();
  const passports = usePassports();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>("qr");
  const [cam, setCam] = useState<CamState>("starting");
  const [problem, setProblem] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [hit, setHit] = useState<string | null>(null);
  const [miss, setMiss] = useState(false);
  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const open = useCallback(
    (text: string) => {
      const m = text.match(/\/m\/p\/([\w-]+)/) ?? text.match(/\/passport\/([\w-]+)/);
      const id = m?.[1] ?? passports.find((p) => text.includes(p.id))?.id;
      if (!id) {
        setMiss(true);
        setTimeout(() => setMiss(false), 1600);
        return false;
      }
      setHit(id);
      navigator.vibrate?.(40);
      setTimeout(() => router.push(`/m/p/${id}`), 550);
      return true;
    },
    [passports, router]
  );

  // Camera + decode loop
  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    let last = 0;
    const detector = window.BarcodeDetector ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;

    // If the browser neither asks nor answers (no prompt shown), offer a tap after a few seconds.
    const slow = setTimeout(() => {
      if (stopped || stream) return;
      setProblem("The browser did not ask for the camera. Tap Turn on camera to ask again.");
      setCam("blocked");
    }, 4000);

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera api");
        stream = await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        setCam("live");
        raf = requestAnimationFrame(tick);
      } catch (e) {
        if (stopped) return;
        setProblem(cameraProblem(e));
        setCam("blocked");
      }
    }

    async function tick(t: number) {
      if (stopped) return;
      raf = requestAnimationFrame(tick);
      if (t - last < 180 || modeRef.current !== "qr") return;
      last = t;
      const v = video.current;
      if (!v || v.readyState < 2) return;
      let text: string | null = null;
      if (detector) {
        const codes = await detector.detect(v).catch(() => []);
        text = codes[0]?.rawValue ?? null;
      } else {
        const c = canvas.current!;
        const w = 480;
        const h = Math.round((v.videoHeight / v.videoWidth) * w) || 360;
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(v, 0, 0, w, h);
        const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
        text = code?.data ?? null;
      }
      if (text && open(text)) stopped = true;
    }

    start();
    return () => {
      stopped = true;
      clearTimeout(slow);
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, attempt]);

  // Ask again from a tap: some browsers (iPhone especially) only show the prompt after a user gesture.
  async function retry() {
    setCam("starting");
    try {
      const s = await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
      s.getTracks().forEach((t) => t.stop());
    } catch {
      /* the effect below reports the reason */
    }
    setAttempt((a) => a + 1);
  }

  async function photo(files: FileList | null) {
    const f = files?.[0];
    if (!f) return;
    if (mode === "label") return pick(files);
    const text = await qrFromImage(f).catch(() => null);
    if (!text || !open(text)) {
      setMiss(true);
      setTimeout(() => setMiss(false), 1600);
    }
  }

  async function snap() {
    const v = video.current;
    if (!v || cam !== "live") return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    navigator.vibrate?.(20);
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.9));
    await sendToNew([await fileToDoc(blob, "label-photo.jpg")]);
  }

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    await sendToNew(await Promise.all([...files].map((f) => fileToDoc(f, f.name))));
  }

  async function sendToNew(docs: Awaited<ReturnType<typeof fileToDoc>>[]) {
    try {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify(docs));
    } catch {
      /* too large for storage: the new page will ask again */
    }
    router.push("/m/new?from=scan");
  }

  const published = passports.filter((p) => p.status === "published");

  return (
    <div className="m fixed inset-0 overflow-hidden bg-black">
      <video ref={video} playsInline muted className={cx("absolute inset-0 size-full object-cover transition-opacity duration-500", cam === "live" ? "opacity-100" : "opacity-0")} />
      <canvas ref={canvas} className="hidden" />

      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-2 px-4 pt-[max(env(safe-area-inset-top),14px)]">
        <Link href="/m" aria-label="Back" className="grid size-11 place-items-center rounded-full bg-black/50 text-white backdrop-blur active:scale-90">
          <ChevronLeft className="size-6" />
        </Link>
        <div className="mx-auto flex rounded-full bg-black/55 p-1 backdrop-blur">
          {(["qr", "label"] as Mode[]).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={cx(
                "flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-4 text-[13.5px] font-medium transition",
                mode === m ? (m === "qr" ? "bg-charge text-[#04120c]" : "bg-spark text-[#1f0d06]") : "text-white/75"
              )}
            >
              {m === "qr" ? <QrCode className="size-4" /> : <Spark className="size-3.5" />}
              {m === "qr" ? "Passport QR" : "Read label"}
            </button>
          ))}
        </div>
        <span className="size-11" />
      </div>

      {/* Viewfinder */}
      {cam !== "blocked" && (
        <div className="absolute inset-0 grid place-items-center">
          <div className={cx("relative transition-all duration-500", mode === "qr" ? "size-[68vw] max-h-[300px] max-w-[300px]" : "h-[58vh] w-[82vw] max-w-[380px]")}>
            {[
              "left-0 top-0 rounded-tl-[22px] border-l-[4px] border-t-[4px]",
              "right-0 top-0 rounded-tr-[22px] border-r-[4px] border-t-[4px]",
              "bottom-0 left-0 rounded-bl-[22px] border-b-[4px] border-l-[4px]",
              "bottom-0 right-0 rounded-br-[22px] border-b-[4px] border-r-[4px]",
            ].map((c) => (
              <span key={c} className={cx("m-corner", c)} style={{ borderColor: hit ? "var(--color-charge)" : mode === "label" ? "var(--color-spark)" : "#fff" }} />
            ))}
            {!hit && <div className="m-scanline" style={mode === "label" ? { background: "var(--color-spark)", boxShadow: "0 0 18px 4px rgba(217,119,87,.55)" } : undefined} />}
            {hit && (
              <div className="m-pop absolute inset-0 grid place-items-center">
                <div className="grid size-20 place-items-center rounded-full bg-charge text-[#04120c] shadow-[0_0_60px_var(--color-charge)]">
                  <ScanLine className="size-9" />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {cam === "starting" && <div className="absolute inset-0 grid place-items-center text-white/60"><Camera className="size-10 animate-pulse" /></div>}

      {/* Blocked camera: still useful */}
      {cam === "blocked" && (
        <div className="absolute inset-0 grid place-items-center px-8 text-center">
          <div className="m-fade-up grid justify-items-center gap-4">
            <div className="grid size-20 place-items-center rounded-[28px] bg-ink-2 text-fg-2">
              <CameraOff className="size-9" />
            </div>
            <p className="font-tight text-[19px] font-semibold text-white">No camera access</p>
            <p className="max-w-[290px] text-[13px] leading-relaxed text-fg-2">{problem}</p>
            <div className="grid w-full gap-2">
              <button onClick={retry} className="m-btn m-btn-light w-full">
                <RotateCcw /> Turn on camera
              </button>
              <label className="m-btn m-btn-charge w-full cursor-pointer">
                <Camera /> {mode === "qr" ? "Photo of the QR code" : "Take a photo"}
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => photo(e.target.files)} />
              </label>
            </div>
            {published.length > 0 && (
              <div className="mt-2 grid w-full gap-2">
                {published.map((p) => (
                  <button key={p.id} onClick={() => open(`/m/p/${p.id}`)} className="m-btn m-btn-ghost w-full">
                    <QrCode /> {p.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {miss && (
        <div className="m-pop absolute inset-x-0 top-24 mx-auto w-fit rounded-full bg-gap px-4 py-2 text-[13px] font-medium text-white">Not a passport QR</div>
      )}

      {/* Bottom controls */}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-8 pb-[max(env(safe-area-inset-bottom),28px)] pt-6">
        <label className="grid size-14 cursor-pointer place-items-center rounded-full bg-black/55 text-white backdrop-blur active:scale-90" aria-label="Upload photo or PDF">
          <ImageUp className="size-6" />
          <input type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={(e) => pick(e.target.files)} />
        </label>
        {mode === "label" ? (
          <button
            onClick={snap}
            disabled={cam !== "live"}
            aria-label="Take photo"
            className="grid size-[78px] cursor-pointer place-items-center rounded-full border-4 border-white/90 bg-spark text-[#1f0d06] shadow-[0_0_40px_rgba(217,119,87,.6)] transition active:scale-90 disabled:opacity-40"
          >
            <Spark className="size-8" />
          </button>
        ) : (
          <div className="grid size-[78px] place-items-center rounded-full border-4 border-white/30 text-white/80">
            <QrCode className="size-8" />
          </div>
        )}
        <span className="size-14" />
      </div>
    </div>
  );
}
