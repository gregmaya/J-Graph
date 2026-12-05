import type { JLayout } from './graph';

export const ROW_GAP = 72;
export const COL_GAP = 50;

export interface JGeometry {
  pos: Map<string, { x: number; y: number; row: number }>;
  rowsY: number[];
  unreachableY: number | null;
  width: number;
  height: number;
}

/** Row 0 (the origins) at the bottom, depth going up; rows centred. */
export function jGeometry(L: JLayout): JGeometry {
  const rows = [...L.rows];
  const hasUnreach = L.unreachable.length > 0;
  const nRows = rows.length + (hasUnreach ? 1 : 0);
  const widest = Math.max(1, ...rows.map((r) => r.length), L.unreachable.length);
  const width = widest * COL_GAP;
  const height = Math.max(0, nRows - 1) * ROW_GAP;
  const yOf = (row: number) => height - row * ROW_GAP;
  const pos = new Map<string, { x: number; y: number; row: number }>();
  const place = (ids: string[], row: number) => {
    const off = (width - ids.length * COL_GAP) / 2;
    ids.forEach((id, i) => pos.set(id, { x: off + (i + 0.5) * COL_GAP, y: yOf(row), row }));
  };
  rows.forEach((ids, d) => place(ids, d));
  if (hasUnreach) place(L.unreachable, rows.length);
  return {
    pos,
    rowsY: rows.map((_, d) => yOf(d)),
    unreachableY: hasUnreach ? yOf(rows.length) : null,
    width,
    height,
  };
}

/** Same-row links and visual links are drawn as curves. */
export function arc(a: { x: number; y: number }, b: { x: number; y: number }, lift = 0.35) {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  // bend towards "up" (negative y) for same-row links
  let nx = -dy / len;
  let ny = dx / len;
  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  const k = Math.min(len * lift, 60);
  return `M${a.x},${a.y} Q${mx + nx * k},${my + ny * k} ${b.x},${b.y}`;
}
