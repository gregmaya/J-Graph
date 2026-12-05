import { DEFAULT_SETTINGS, type GLink, type GNode, type Project, type Scenario } from './types';

export class ProjectError extends Error {}

interface Graph {
  nodes: GNode[];
  links: GLink[];
  origins: string[];
}

/** Validate one graph: unique ids, no dangling links; drops self-links and duplicates. */
function parseGraph(raw: any, groupIds: Set<string>): Graph {
  if (!Array.isArray(raw?.nodes) || !Array.isArray(raw?.links)) throw new ProjectError('bad-shape');
  const ids = new Set<string>();
  let seenExterior = false;
  const nodes: GNode[] = raw.nodes.map((n: any) => {
    const id = String(n.id);
    if (ids.has(id)) throw new ProjectError('duplicate-node');
    ids.add(id);
    const group = n.group == null ? null : String(n.group);
    const node: GNode = {
      id,
      label: String(n.label ?? id),
      x: Number(n.x) || 0,
      y: Number(n.y) || 0,
      group: group && groupIds.has(group) ? group : null,
    };
    if (n.exterior && !seenExterior) {
      node.exterior = true;
      seenExterior = true;
    }
    return node;
  });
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
  const origins = Array.isArray(raw.origins) ? raw.origins.map(String).filter((o: string) => ids.has(o)) : [];
  return { nodes, links, origins };
}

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

  const groups = Array.isArray(raw.groups)
    ? raw.groups.map((g: any) => ({ id: String(g.id), name: String(g.name ?? g.id), color: String(g.color ?? '#888888') }))
    : [];
  const groupIds = new Set<string>(groups.map((g: any) => g.id));
  const top = parseGraph(raw, groupIds);
  const plan =
    raw.plan && typeof raw.plan.image === 'string' && raw.plan.image.startsWith('data:image/')
      ? { image: raw.plan.image, width: Number(raw.plan.width) || 1000, height: Number(raw.plan.height) || 1000 }
      : null;
  const p: Project = {
    format: 1,
    name: String(raw.name ?? 'Untitled'),
    plan,
    ...top,
    groups,
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings ?? {}) },
  };

  if (Array.isArray(raw.scenarios) && raw.scenarios.length) {
    const seen = new Set<string>();
    const scenarios: Scenario[] = raw.scenarios.map((s: any, i: number) => {
      let id = String(s.id ?? `s${i + 1}`);
      while (seen.has(id)) id += '_';
      seen.add(id);
      return { id, name: String(s.name ?? id), ...parseGraph(s, groupIds) };
    });
    const active = scenarios.some((s) => s.id === raw.activeScenario) ? String(raw.activeScenario) : scenarios[0].id;
    // the top-level graph is the active scenario's
    p.scenarios = scenarios.map((s) => (s.id === active ? { ...s, ...top } : s));
    p.activeScenario = active;
  }
  return p;
}

/** Serialise, with the active scenario's entry brought up to date from the top-level graph. */
export function serialiseProject(p: Project): string {
  if (!p.scenarios?.length) return JSON.stringify(p, null, 2);
  const out = {
    ...p,
    scenarios: p.scenarios.map((s) =>
      s.id === p.activeScenario ? { ...s, nodes: p.nodes, links: p.links, origins: p.origins } : s,
    ),
  };
  return JSON.stringify(out, null, 2);
}
