import type { Adj } from './adjacency';

export interface JLayout {
  /** rows[0] holds the origins (drawn at the bottom); rows[d] the spaces at depth d. */
  rows: string[][];
  /** Spaces not reachable from any origin; drawn greyed above the top row. */
  unreachable: string[];
  /** Row index and position within the row (unreachable spaces get row = rows.length). */
  pos: Map<string, { row: number; col: number }>;
  crossings: number;
}

/**
 * J-graph layout: rows by depth from the origins, then barycentre sweeps to
 * reduce crossings between adjacent rows. The best order seen is kept, so the
 * sweeps never make crossings worse than the initial (BFS discovery) order.
 */
export function jLayout(adj: Adj, depth: Map<string, number | null>, sweeps = 8): JLayout {
  const maxD = Math.max(-1, ...[...depth.values()].filter((d): d is number => d !== null));
  const rows: string[][] = Array.from({ length: maxD + 1 }, () => []);
  const unreachable: string[] = [];

  // Initial order: origins in given order, then each row by the position of its first parent.
  const order = new Map<string, number>();
  const byDepth = [...depth.entries()].filter(([, d]) => d !== null) as [string, number][];
  const row0 = byDepth.filter(([, d]) => d === 0).map(([id]) => id);
  if (maxD >= 0) rows[0] = row0;
  row0.forEach((id, i) => order.set(id, i));
  for (let d = 1; d <= maxD; d++) {
    const ids = byDepth.filter(([, dd]) => dd === d).map(([id]) => id);
    const key = (id: string) =>
      Math.min(...[...adj.get(id)!].filter((n) => depth.get(n) === d - 1).map((n) => order.get(n)!));
    const keyed = ids.map((id, i) => ({ id, k: key(id), i }));
    keyed.sort((a, b) => a.k - b.k || a.i - b.i);
    rows[d] = keyed.map((x) => x.id);
    rows[d].forEach((id, i) => order.set(id, i));
  }
  for (const [id, d] of depth) if (d === null) unreachable.push(id);

  let best = rows.map((r) => [...r]);
  let bestC = totalCrossings(adj, best);
  let cur = rows.map((r) => [...r]);
  for (let s = 0; s < sweeps && bestC > 0; s++) {
    const up = s % 2 === 0;
    const range = up ? range1(1, cur.length) : range1(cur.length - 2, -1);
    for (const d of range) {
      const ref = cur[up ? d - 1 : d + 1];
      if (!ref) continue;
      const refPos = new Map(ref.map((id, i) => [id, i]));
      const bary = cur[d].map((id, i) => {
        const ps = [...adj.get(id)!].map((n) => refPos.get(n)).filter((x): x is number => x !== undefined);
        return { id, b: ps.length ? ps.reduce((a, c) => a + c, 0) / ps.length : i, i };
      });
      bary.sort((a, b) => a.b - b.b || a.i - b.i);
      cur[d] = bary.map((x) => x.id);
    }
    const c = totalCrossings(adj, cur);
    if (c < bestC) {
      bestC = c;
      best = cur.map((r) => [...r]);
    }
  }

  const pos = new Map<string, { row: number; col: number }>();
  best.forEach((r, ri) => r.forEach((id, ci) => pos.set(id, { row: ri, col: ci })));
  unreachable.forEach((id, ci) => pos.set(id, { row: best.length, col: ci }));
  return { rows: best, unreachable, pos, crossings: bestC };
}

function range1(from: number, to: number): number[] {
  const out: number[] = [];
  if (from <= to) for (let i = from; i < to; i++) out.push(i);
  else for (let i = from; i > to; i--) out.push(i);
  return out;
}

/** Crossings between edges joining adjacent rows (same-row links are drawn as arcs). */
export function totalCrossings(adj: Adj, rows: string[][]): number {
  let total = 0;
  for (let d = 0; d + 1 < rows.length; d++) {
    const lo = new Map(rows[d].map((id, i) => [id, i]));
    const hi = new Map(rows[d + 1].map((id, i) => [id, i]));
    const edges: [number, number][] = [];
    for (const [id, i] of lo) for (const n of adj.get(id)!) if (hi.has(n)) edges.push([i, hi.get(n)!]);
    edges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    // count inversions in the second coordinate (strictly crossing pairs)
    for (let i = 0; i < edges.length; i++)
      for (let j = i + 1; j < edges.length; j++)
        if (edges[i][0] < edges[j][0] && edges[i][1] > edges[j][1]) total++;
  }
  return total;
}
