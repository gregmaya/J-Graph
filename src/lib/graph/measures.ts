import { adjacency, bfs, components, type Adj } from './adjacency';
import { spaceTypes } from './spaceTypes';
import type { NodeMeasures, Project } from './types';

/** Dₖ, the RA of the root of a diamond-shaped graph with k nodes (Hillier & Hanson 1984). */
export function dValue(k: number): number | null {
  if (k < 3) return null;
  return (2 * (k * (Math.log2((k + 2) / 3) - 1) + 1)) / ((k - 1) * (k - 2));
}

export interface Analysis {
  nodes: Map<string, NodeMeasures>;
  components: string[][];
  /** Origins that exist in the graph (exterior used if none are set). */
  origins: string[];
  usedDefaultOrigin: boolean;
  maxDepth: number | null;
  adj: Adj;
}

export function effectiveOrigins(p: Project): { origins: string[]; usedDefault: boolean } {
  const ids = new Set(p.nodes.map((n) => n.id));
  const set = p.origins.filter((o) => ids.has(o));
  if (set.length) return { origins: set, usedDefault: false };
  const ext = p.nodes.find((n) => n.exterior);
  return ext ? { origins: [ext.id], usedDefault: true } : { origins: [], usedDefault: false };
}

export function analyse(p: Project): Analysis {
  const ids = p.nodes.map((n) => n.id);
  const adj = adjacency(ids, p.links, 'access');
  const comps = components(adj);
  const { origins, usedDefault } = effectiveOrigins(p);
  const depth = bfs(adj, origins);
  const types = spaceTypes(adj);
  const nodes = new Map<string, NodeMeasures>();

  comps.forEach((comp, ci) => {
    const k = comp.length;
    const dk = dValue(k);
    for (const id of comp) {
      let td = 0;
      for (const d of bfs(adj, [id]).values()) td += d;
      const md = k > 1 ? td / (k - 1) : null;
      const ra = md !== null && k > 2 ? (2 * (md - 1)) / (k - 2) : null;
      const rra = ra !== null && dk ? ra / dk : null;
      const integration = rra === null ? null : rra === 0 ? Infinity : 1 / rra;
      nodes.set(id, {
        id,
        component: ci,
        componentSize: k,
        depth: depth.get(id) ?? null,
        td,
        md,
        ra,
        rra,
        integration,
        type: types.get(id)!,
      });
    }
  });

  let maxDepth: number | null = null;
  for (const d of depth.values()) maxDepth = maxDepth === null ? d : Math.max(maxDepth, d);
  return { nodes, components: comps, origins, usedDefaultOrigin: usedDefault, maxDepth, adj };
}
