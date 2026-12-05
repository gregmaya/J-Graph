import type { Adj } from './adjacency';
import type { SpaceType } from './types';

/**
 * Space types by pruning (Hillier 1996), as decided in the design brief:
 * remove dead ends repeatedly; removed spaces are A (one link) or B (more).
 * In the remainder, spaces with exactly two links are C, more are D, except
 * that a space whose links in the remainder are all bridges (it sits on a
 * chain joining rings, on no ring) is B.
 */
export function spaceTypes(adj: Adj): Map<string, SpaceType> {
  const rem = new Map<string, Set<string>>();
  for (const [k, v] of adj) rem.set(k, new Set(v));
  const pruned = new Set<string>();
  for (;;) {
    const leaves = [...rem.keys()].filter((k) => rem.get(k)!.size <= 1);
    if (!leaves.length) break;
    for (const l of leaves) {
      pruned.add(l);
      for (const n of rem.get(l)!) rem.get(n)?.delete(l);
      rem.delete(l);
    }
  }
  const bridges = findBridges(rem);
  const out = new Map<string, SpaceType>();
  for (const [id, nbrs] of adj) {
    if (pruned.has(id)) {
      out.set(id, nbrs.size <= 1 ? 'A' : 'B');
      continue;
    }
    const r = rem.get(id)!;
    const allBridges = [...r].every((n) => bridges.has(edgeKey(id, n)));
    out.set(id, allBridges ? 'B' : r.size === 2 ? 'C' : 'D');
  }
  return out;
}

export function edgeKey(a: string, b: string): string {
  return a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
}

/** Bridges by Tarjan's low-link method (iterative, safe for large graphs). */
export function findBridges(adj: Adj): Set<string> {
  const disc = new Map<string, number>();
  const low = new Map<string, number>();
  const out = new Set<string>();
  let t = 0;
  for (const root of adj.keys()) {
    if (disc.has(root)) continue;
    disc.set(root, t);
    low.set(root, t++);
    const stack: { v: string; parent: string | null; it: Iterator<string> }[] = [
      { v: root, parent: null, it: adj.get(root)![Symbol.iterator]() },
    ];
    while (stack.length) {
      const top = stack[stack.length - 1];
      const nx = top.it.next();
      if (!nx.done) {
        const w = nx.value;
        if (w === top.parent) continue;
        if (disc.has(w)) {
          low.set(top.v, Math.min(low.get(top.v)!, disc.get(w)!));
        } else {
          disc.set(w, t);
          low.set(w, t++);
          stack.push({ v: w, parent: top.v, it: adj.get(w)![Symbol.iterator]() });
        }
      } else {
        stack.pop();
        if (top.parent !== null) {
          const p = top.parent;
          low.set(p, Math.min(low.get(p)!, low.get(top.v)!));
          if (low.get(top.v)! > disc.get(p)!) out.add(edgeKey(p, top.v));
        }
      }
    }
  }
  return out;
}
