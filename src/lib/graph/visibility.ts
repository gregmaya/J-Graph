import { adjacency } from './adjacency';
import type { Project } from './types';

export interface Visibility {
  /** Number of spaces each space sees (access neighbours ∪ visual links, + itself if set). */
  count: Map<string, number>;
  viewOutside: Map<string, boolean>;
}

/** Visual links never feed back into the access analysis; this is a separate layer. */
export function visibility(p: Project): Visibility {
  const ids = p.nodes.map((n) => n.id);
  const acc = adjacency(ids, p.links, 'access');
  const vis = adjacency(ids, p.links, 'visual');
  const ext = p.nodes.find((n) => n.exterior)?.id ?? null;
  const count = new Map<string, number>();
  const viewOutside = new Map<string, boolean>();
  for (const id of ids) {
    const seen = new Set([...acc.get(id)!, ...vis.get(id)!]);
    count.set(id, seen.size + (p.settings.countSelf ? 1 : 0));
    viewOutside.set(id, ext !== null && id !== ext && seen.has(ext));
  }
  return { count, viewOutside };
}
