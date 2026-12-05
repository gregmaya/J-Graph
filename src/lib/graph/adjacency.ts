import type { GLink, LinkKind } from './types';

export type Adj = Map<string, Set<string>>;

export function adjacency(ids: Iterable<string>, links: GLink[], kind: LinkKind = 'access'): Adj {
  const adj: Adj = new Map();
  for (const id of ids) adj.set(id, new Set());
  for (const l of links) {
    if (l.kind !== kind || l.a === l.b) continue;
    adj.get(l.a)?.add(l.b);
    adj.get(l.b)?.add(l.a);
  }
  return adj;
}

/** Breadth-first search from one or more sources. Unreached nodes are absent. */
export function bfs(adj: Adj, sources: Iterable<string>): Map<string, number> {
  const dist = new Map<string, number>();
  let frontier: string[] = [];
  for (const s of sources) {
    if (adj.has(s) && !dist.has(s)) {
      dist.set(s, 0);
      frontier.push(s);
    }
  }
  let d = 0;
  while (frontier.length) {
    d++;
    const next: string[] = [];
    for (const u of frontier) {
      for (const v of adj.get(u)!) {
        if (!dist.has(v)) {
          dist.set(v, d);
          next.push(v);
        }
      }
    }
    frontier = next;
  }
  return dist;
}

export function components(adj: Adj): string[][] {
  const seen = new Set<string>();
  const out: string[][] = [];
  for (const id of adj.keys()) {
    if (seen.has(id)) continue;
    const comp = [...bfs(adj, [id]).keys()];
    comp.forEach((c) => seen.add(c));
    out.push(comp);
  }
  return out;
}
