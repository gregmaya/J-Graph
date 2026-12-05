import { DEFAULT_SETTINGS, type GLink, type Project } from './types';

export class ProjectError extends Error {}

/** Parse and validate a `.jgraph.json` document (format 1). Throws ProjectError. */
export function parseProject(text: string): Project {
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProjectError('not-json');
  }
  // fixtures wrap the project; accept them too
  if (raw && raw.project && raw.expected) raw = raw.project;
  if (!raw || typeof raw !== 'object') throw new ProjectError('not-json');
  if (raw.format !== 1) throw new ProjectError('bad-format');
  if (!Array.isArray(raw.nodes) || !Array.isArray(raw.links)) throw new ProjectError('bad-shape');

  const ids = new Set<string>();
  const nodes = raw.nodes.map((n: any) => {
    const id = String(n.id);
    if (ids.has(id)) throw new ProjectError('duplicate-node');
    ids.add(id);
    return {
      id,
      label: String(n.label ?? id),
      x: Number(n.x) || 0,
      y: Number(n.y) || 0,
      group: n.group == null ? null : String(n.group),
      ...(n.exterior ? { exterior: true } : {}),
    };
  });
  let seenExterior = false;
  for (const n of nodes) {
    if (n.exterior) {
      if (seenExterior) delete n.exterior;
      seenExterior = true;
    }
  }
  const links: GLink[] = [];
  const keys = new Set<string>();
  for (const l of raw.links) {
    const a = String(l.a);
    const b = String(l.b);
    const kind = l.kind === 'visual' ? 'visual' : 'access';
    if (!ids.has(a) || !ids.has(b)) throw new ProjectError('dangling-link');
    if (a === b) continue;
    const key = `${kind}:${a < b ? a + '|' + b : b + '|' + a}`;
    if (keys.has(key)) continue;
    keys.add(key);
    links.push({ a, b, kind });
  }
  const groups = Array.isArray(raw.groups)
    ? raw.groups.map((g: any) => ({ id: String(g.id), name: String(g.name ?? g.id), color: String(g.color ?? '#888888') }))
    : [];
  const groupIds = new Set(groups.map((g: any) => g.id));
  nodes.forEach((n: any) => {
    if (n.group && !groupIds.has(n.group)) n.group = null;
  });
  const plan =
    raw.plan && typeof raw.plan.image === 'string' && raw.plan.image.startsWith('data:image/')
      ? { image: raw.plan.image, width: Number(raw.plan.width) || 1000, height: Number(raw.plan.height) || 1000 }
      : null;
  return {
    format: 1,
    name: String(raw.name ?? 'Untitled'),
    plan,
    nodes,
    links,
    groups,
    origins: Array.isArray(raw.origins) ? raw.origins.map(String).filter((o: string) => ids.has(o)) : [],
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings ?? {}) },
  };
}

export function serialiseProject(p: Project): string {
  return JSON.stringify(p, null, 2);
}
