"use client";

import { cellSummary, type Cell, type CellStatus } from "@/lib/mobile";

export const STATUS_COLOR: Record<CellStatus, string> = {
  done: "var(--color-charge)",
  draft: "var(--color-review)",
  conflict: "var(--color-clash)",
  missing: "var(--color-gap)",
};

export const STATUS_LABEL: Record<CellStatus, string> = { done: "Done", draft: "AI draft", conflict: "Conflict", missing: "Gap" };

/** The signature element: one cell per required passport field. */
export function ChargeBattery({ cells, onCell, rows }: { cells: Cell[]; onCell?: (c: Cell) => void; rows?: number }) {
  const r = rows ?? (cells.length > 40 ? 4 : cells.length > 20 ? 3 : 2);
  const cols = Math.ceil(cells.length / r) || 1;
  return (
    <div className="m-charging flex items-center" role="img" aria-label={`Battery with ${cells.length} fields`}>
      <div className="flex-1 rounded-[16px] border-2 border-edge-2 bg-ink-1 p-[6px]">
        <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: r > 3 ? 18 : 24 }}>
          {cells.map((c, i) => (
            <button
              key={c.key}
              type="button"
              className="m-cell cursor-pointer"
              data-s={c.status}
              style={{ ["--i" as string]: i }}
              aria-label={`${c.label}: ${STATUS_LABEL[c.status]}`}
              title={`${c.label} · ${STATUS_LABEL[c.status]}`}
              onClick={() => onCell?.(c)}
            />
          ))}
        </div>
      </div>
      <div className="ml-[3px] h-9 w-[7px] rounded-r-md bg-edge-2" />
    </div>
  );
}

export function BatteryLegend({ cells }: { cells: Cell[] }) {
  const s = cellSummary(cells);
  const items: [CellStatus, number][] = [
    ["done", s.done],
    ["draft", s.draft],
    ["conflict", s.conflict],
    ["missing", s.missing],
  ];
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {items
        .filter(([, n]) => n > 0)
        .map(([st, n]) => (
          <span key={st} className="flex items-center gap-1.5 text-[12.5px] text-fg-2">
            <i
              className="inline-block size-2.5 rounded-[3px]"
              style={
                st === "missing"
                  ? { boxShadow: "inset 0 0 0 1.25px var(--color-gap)", background: "repeating-linear-gradient(135deg, rgba(255,61,127,.35) 0 2px, transparent 2px 4px)" }
                  : { background: STATUS_COLOR[st] }
              }
            />
            {STATUS_LABEL[st]} <b className="num font-medium text-fg">{n}</b>
          </span>
        ))}
    </div>
  );
}

/** Small battery for lists and cards. */
export function MiniBattery({ pct, cells, className }: { pct: number; cells?: Cell[]; className?: string }) {
  const s = cells ? cellSummary(cells) : null;
  const parts: [string, number][] = s
    ? [
        [STATUS_COLOR.done, s.done],
        [STATUS_COLOR.draft, s.draft],
        [STATUS_COLOR.conflict, s.conflict],
      ]
    : [[pct >= 90 ? STATUS_COLOR.done : pct >= 60 ? STATUS_COLOR.draft : STATUS_COLOR.missing, pct]];
  const total = s ? s.total || 1 : 100;
  return (
    <span className={`inline-flex items-center gap-1.5 ${className ?? ""}`}>
      <span className="flex h-[18px] w-[46px] gap-px overflow-hidden rounded-[5px] border-[1.5px] border-edge-2 p-[2px]">
        {parts.map(([c, n], i) => (
          <b key={i} className="h-full rounded-[2px]" style={{ width: `${(100 * n) / total}%`, background: c }} />
        ))}
      </span>
      <span className="-ml-[5px] h-[7px] w-[3px] rounded-r-[2px] bg-edge-2" />
      <span className="num text-[12.5px] font-medium">{pct}%</span>
    </span>
  );
}
