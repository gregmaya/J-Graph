import { DEFAULT_SETTINGS, type Attribution, type Crop, type Floor, type GLink, type GNode, type PlanImage, type Project, type Scenario } from './types';

export class ProjectError extends Error {}

interface Graph {
  nodes: GNode[];
  links: GLink[];
  origins: string[];
}

/** Validate one graph: unique ids, no dangling links; drops self-links and duplicates. */
function parseGraph(raw: any, groupIds: Set<string>, floorIds: string[]): Graph {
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
      floor: n.floor != null && floorIds.includes(String(n.floor)) ? String(n.floor) : floorIds[0],
    };
    if (typeof n.name === 'string' && n.name.trim()) node.name = n.name.trim();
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
  const isImage = (x: any) => typeof x === 'string' && x.startsWith('data:image/');

  // images and floors; a legacy single `plan` becomes one image and one floor
  const images: PlanImage[] = [];
  if (Array.isArray(raw.images)) {
    for (const im of raw.images) {
      const id = String(im?.id ?? '');
      if (!id || !isImage(im.image) || images.some((x) => x.id === id)) continue;
      images.push({ id, image: im.image, width: Number(im.width) || 1000, height: Number(im.height) || 1000 });
    }
  }
  let floors: Floor[] = [];
  if (Array.isArray(raw.floors)) {
    for (const [i, fl] of raw.floors.entries()) {
      let id = String(fl?.id ?? `f${i + 1}`);
      while (floors.some((x) => x.id === id)) id += '_';
      const imageId = fl?.imageId != null && images.some((x) => x.id === String(fl.imageId)) ? String(fl.imageId) : null;
      floors.push({ id, name: String(fl?.name ?? `Floor ${i + 1}`), imageId, crop: parseCrop(fl?.crop) });
    }
  }
  if (!floors.length) {
    let imageId: string | null = null;
    if (raw.plan && isImage(raw.plan.image)) {
      imageId = 'img1';
      images.push({ id: imageId, image: raw.plan.image, width: Number(raw.plan.width) || 1000, height: Number(raw.plan.height) || 1000 });
    }
    floors = [{ id: 'f1', name: 'Floor 1', imageId, crop: null }];
  }
  const floorIds = floors.map((f) => f.id);

  const top = parseGraph(raw, groupIds, floorIds);
  const p: Project = {
    format: 1,
    name: String(raw.name ?? 'Untitled'),
    plan: null,
    images,
    floors,
    ...top,
    groups,
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings ?? {}) },
  };

  const at = parseAttribution(raw.attribution);
  if (at) p.attribution = at;

  if (Array.isArray(raw.scenarios) && raw.scenarios.length) {
    const seen = new Set<string>();
    const scenarios: Scenario[] = raw.scenarios.map((s: any, i: number) => {
      let id = String(s.id ?? `s${i + 1}`);
      while (seen.has(id)) id += '_';
      seen.add(id);
      return { id, name: String(s.name ?? id), ...parseGraph(s, groupIds, floorIds) };
    });
    const active = scenarios.some((s) => s.id === raw.activeScenario) ? String(raw.activeScenario) : scenarios[0].id;
    // the top-level graph is the active scenario's
    p.scenarios = scenarios.map((s) => (s.id === active ? { ...s, ...top } : s));
    p.activeScenario = active;
  }
  return p;
}

const httpUrl = (u: unknown) => (typeof u === 'string' && /^https?:\/\//.test(u) ? u : undefined);

function parseAttribution(a: any): Attribution | null {
  if (!a || typeof a !== 'object' || typeof a.text !== 'string' || !a.text.trim()) return null;
  const out: Attribution = { text: a.text.trim() };
  if (typeof a.licence === 'string') out.licence = a.licence;
  if (a.source && typeof a.source.name === 'string') {
    out.source = { name: a.source.name };
    const url = httpUrl(a.source.url);
    if (url) out.source.url = url;
  }
  if (typeof a.sample === 'string') out.sample = a.sample;
  if (typeof a.title === 'string') out.title = a.title;
  return out;
}

function parseCrop(c: any): Crop | null {
  if (!c || typeof c !== 'object') return null;
  const [x, y, w, h] = [c.x, c.y, c.w, c.h].map(Number);
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
  return { x, y, w, h };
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
