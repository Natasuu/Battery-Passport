"use client";

// The 2-minute pitch: a presenter page (/m/demo) that walks through every feature with real
// Claude calls. Files are loaded for you, so nobody fumbles with uploads on stage.

import { useSyncExternalStore } from "react";

/** Loaded automatically in the "Snap documents" scene. Missing images are skipped. */
export const DEMO_FILES = [
  { name: "battery-label.jpg", url: "/demo/battery-label.jpg" },
  { name: "pack-datasheet-v3.pdf", url: "/samples/pack-datasheet-v3.pdf" },
  { name: "pack-datasheet-v2.pdf", url: "/samples/pack-datasheet-v2.pdf" },
  { name: "safety-data-sheet.pdf", url: "/samples/safety-data-sheet.pdf" },
];

/** The battery that has a passport on the API, with live BMS data. */
export const DEMO_SERIAL = "EBW-P77-26110042";
/** The seeded e-bike draft with gaps, a clash and a test-lab reply that was not enough. */
export const DEMO_DRAFT = "bp-ebike-500";

/** A test-lab answer that covers only part of the request, so Claude has something to catch. */
export const DEMO_REPLY = `Hi,

attached is the IEC 62133-2 safety test report for PP-36V-500 (report no. TL-26-0412, passed).
Internal resistance at 25 °C is 82 mOhm.
Cycle life data is still being measured; we expect results in January.

Best regards,
Mira Okafor, Lakeside Test Lab`;

const KEY = "bp.demo";
const listeners = new Set<() => void>();

export function setDemo(on: boolean) {
  try {
    if (on) sessionStorage.setItem(KEY, "1");
    else sessionStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
  listeners.forEach((l) => l());
}

function read() {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** True while the presenter runs the demo (shows the "next scene" pill and example replies). */
export function useDemo(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => false
  );
}
