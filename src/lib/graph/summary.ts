import type { Analysis } from './measures';
import type { Visibility } from './visibility';
import type { Project, SpaceType } from './types';
import { floorOf } from './floors';

export interface Summary {
  key: string; // 'all' or group id or 'none'
  name: string;
  spaces: number;
  accessLinks: number;
  maxDepth: number | null;
  meanMd: number | null;
  meanIntegration: number | null;
  types: Record<SpaceType, number>;
  visualRelations: number;
  meanVisibility: number | null;
  viewOutside: number;
  viewOutsideShare: number | null;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * Graph-wide summary, and the same per group. The exterior is left out of
 * every summary (it has its own row in the per-space table).
 * "Visual relations" for a set of spaces = the sum of their visibility counts.
 */
export function summaries(p: Project, a: Analysis, v: Visibility): Summary[] {
  const spaces = p.nodes.filter((n) => !n.exterior);
  const make = (key: string, name: string, ids: string[], accessLinks: number): Summary => {
    const m = ids.map((id) => a.nodes.get(id)!);
    const depths = m.map((x) => x.depth).filter((d): d is number => d !== null);
    const vis = ids.map((id) => v.count.get(id)!);
    const outside = ids.filter((id) => v.viewOutside.get(id)).length;
    const types = { A: 0, B: 0, C: 0, D: 0 } as Record<SpaceType, number>;
    m.forEach((x) => types[x.type]++);
    const total = vis.reduce((s, x) => s + x, 0);
    return {
      key,
      name,
      spaces: ids.length,
      accessLinks,
      maxDepth: depths.length ? Math.max(...depths) : null,
      meanMd: mean(m.map((x) => x.md).filter((x): x is number => x !== null)),
      meanIntegration: mean(
        m.map((x) => x.integration).filter((x): x is number => x !== null && Number.isFinite(x)),
      ),
      types,
      visualRelations: total,
      meanVisibility: ids.length ? total / ids.length : null,
      viewOutside: outside,
      viewOutsideShare: ids.length ? outside / ids.length : null,
    };
  };
  const accessCount = p.links.filter((l) => l.kind === 'access').length;
  const all = make('all', 'All spaces', spaces.map((n) => n.id), accessCount);
  all.maxDepth = a.maxDepth;
  const out = [all];
  if (p.groups.length) {
    for (const g of p.groups) {
      const ids = spaces.filter((n) => n.group === g.id).map((n) => n.id);
      const inG = new Set(ids);
      const links = p.links.filter((l) => l.kind === 'access' && inG.has(l.a) && inG.has(l.b)).length;
      out.push(make(g.id, g.name, ids, links));
    }
    const none = spaces.filter((n) => !n.group || !p.groups.some((g) => g.id === n.group));
    if (none.length) {
      const inN = new Set(none.map((n) => n.id));
      const links = p.links.filter((l) => l.kind === 'access' && inN.has(l.a) && inN.has(l.b)).length;
      out.push(make('none', 'No group', [...inN], links));
    }
  }
  // the same per floor, top floor first; a stair counts on neither floor's own links
  if (p.floors?.length > 1) {
    for (const f of [...p.floors].reverse()) {
      const ids = spaces.filter((n) => floorOf(p, n) === f.id).map((n) => n.id);
      const inF = new Set(ids);
      const links = p.links.filter((l) => l.kind === 'access' && inF.has(l.a) && inF.has(l.b)).length;
      out.push(make(`floor:${f.id}`, f.name, ids, links));
    }
  }
  return out;
}
