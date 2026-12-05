import { analyse, type Analysis } from './measures';
import { summaries } from './summary';
import { visibility } from './visibility';
import type { NodeMeasures, Project, SpaceType } from './types';

/**
 * Comparing two scenarios that may have different numbers of spaces.
 *
 * Only size-independent quantities are compared directly:
 * - integration (1/RRA) and RRA are normalised against the D-value for k;
 * - the integration rank (percentile within its own scenario) says how central a
 *   space is relative to the rest of its building, whatever the size;
 * - depth from origins is in steps, a unit that means the same in both;
 * - space-type counts are given as shares of all spaces.
 * TD and MD grow with k, so they are shown per scenario but not differenced.
 */

/** Percentile rank of each space's integration among the spaces of its scenario (exterior excluded). */
export function integrationPercentile(p: Project, a: Analysis): Map<string, number | null> {
  const ids = p.nodes.filter((n) => !n.exterior).map((n) => n.id);
  const vals = ids
    .map((id) => ({ id, v: a.nodes.get(id)!.integration }))
    .filter((x): x is { id: string; v: number } => x.v !== null);
  const out = new Map<string, number | null>();
  for (const n of p.nodes) out.set(n.id, null);
  if (vals.length === 1) out.set(vals[0].id, 50);
  if (vals.length < 2) return out;
  for (const x of vals) {
    let below = 0;
    let equal = 0;
    for (const y of vals) {
      if (y.v < x.v) below++;
      else if (y.v === x.v) equal++;
    }
    out.set(x.id, ((below + (equal - 1) / 2) / (vals.length - 1)) * 100);
  }
  return out;
}

/** Mean depth from the origins: depths of the other reachable spaces over their number (k − m). */
export function meanDepthFromOrigins(p: Project, a: Analysis): number | null {
  const origins = new Set(a.origins);
  const ds = p.nodes
    .filter((n) => !n.exterior && !origins.has(n.id))
    .map((n) => a.nodes.get(n.id)!.depth)
    .filter((d): d is number => d !== null);
  return ds.length ? ds.reduce((s, d) => s + d, 0) / ds.length : null;
}

export type RowStatus = 'same' | 'changed' | 'added' | 'removed';

export interface CompareRow {
  id: string;
  label: string;
  exterior: boolean;
  status: RowStatus;
  a: NodeMeasures | null;
  b: NodeMeasures | null;
  pctA: number | null;
  pctB: number | null;
  dDepth: number | null;
  dIntegration: number | null;
  dPct: number | null;
  typeChanged: boolean;
}

export interface CompareSummaryRow {
  key: string;
  a: number | null;
  b: number | null;
  /** false for quantities that grow with the number of spaces */
  sizeNormalised: boolean;
  pct?: boolean;
}

export interface Comparison {
  rows: CompareRow[];
  summary: CompareSummaryRow[];
  linksAdded: [string, string][];
  linksRemoved: [string, string][];
}

const diff = (x: number | null | undefined, y: number | null | undefined) =>
  x === null || x === undefined || y === null || y === undefined || !Number.isFinite(x) || !Number.isFinite(y)
    ? null
    : y - x;

const accessKeys = (p: Project) =>
  new Map(
    p.links
      .filter((l) => l.kind === 'access')
      .map((l) => [l.a < l.b ? `${l.a}|${l.b}` : `${l.b}|${l.a}`, [l.a, l.b] as [string, string]]),
  );

export function compare(pa: Project, pb: Project): Comparison {
  const aa = analyse(pa);
  const ab = analyse(pb);
  const pctA = integrationPercentile(pa, aa);
  const pctB = integrationPercentile(pb, ab);
  const ka = accessKeys(pa);
  const kb = accessKeys(pb);
  const linksAdded = [...kb].filter(([k]) => !ka.has(k)).map(([, v]) => v);
  const linksRemoved = [...ka].filter(([k]) => !kb.has(k)).map(([, v]) => v);
  const touched = new Set([...linksAdded, ...linksRemoved].flat());

  const byIdA = new Map(pa.nodes.map((n) => [n.id, n]));
  const byIdB = new Map(pb.nodes.map((n) => [n.id, n]));
  const ids = [...pa.nodes.map((n) => n.id), ...pb.nodes.map((n) => n.id).filter((id) => !byIdA.has(id))];
  const rows: CompareRow[] = ids.map((id) => {
    const na = byIdA.get(id);
    const nb = byIdB.get(id);
    const a = na ? aa.nodes.get(id)! : null;
    const b = nb ? ab.nodes.get(id)! : null;
    const status: RowStatus = !na ? 'added' : !nb ? 'removed' : touched.has(id) ? 'changed' : 'same';
    return {
      id,
      label: (nb ?? na)!.label,
      exterior: !!(nb ?? na)!.exterior,
      status,
      a,
      b,
      pctA: na ? pctA.get(id)! : null,
      pctB: nb ? pctB.get(id)! : null,
      dDepth: diff(a?.depth, b?.depth),
      dIntegration: diff(a?.integration, b?.integration),
      dPct: diff(na ? pctA.get(id) : null, nb ? pctB.get(id) : null),
      typeChanged: !!a && !!b && a.type !== b.type,
    };
  });

  const sa = summaries(pa, aa, visibility(pa))[0];
  const sb = summaries(pb, ab, visibility(pb))[0];
  const share = (s: typeof sa, t: SpaceType) => (s.spaces ? s.types[t] / s.spaces : null);
  const meanRra = (p: Project, a: Analysis) => {
    const xs = p.nodes.filter((n) => !n.exterior).map((n) => a.nodes.get(n.id)!.rra).filter((x): x is number => x !== null);
    return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null;
  };
  const summary: CompareSummaryRow[] = [
    { key: 'spaces', a: sa.spaces, b: sb.spaces, sizeNormalised: false },
    { key: 'links', a: sa.accessLinks, b: sb.accessLinks, sizeNormalised: false },
    { key: 'linksPerSpace', a: sa.spaces ? sa.accessLinks / sa.spaces : null, b: sb.spaces ? sb.accessLinks / sb.spaces : null, sizeNormalised: true },
    { key: 'maxDepth', a: sa.maxDepth, b: sb.maxDepth, sizeNormalised: false },
    { key: 'meanDepthOrigins', a: meanDepthFromOrigins(pa, aa), b: meanDepthFromOrigins(pb, ab), sizeNormalised: false },
    { key: 'meanMd', a: sa.meanMd, b: sb.meanMd, sizeNormalised: false },
    { key: 'meanRra', a: meanRra(pa, aa), b: meanRra(pb, ab), sizeNormalised: true },
    { key: 'meanIntegration', a: sa.meanIntegration, b: sb.meanIntegration, sizeNormalised: true },
    ...(['A', 'B', 'C', 'D'] as SpaceType[]).map((t) => ({ key: `type${t}`, a: share(sa, t), b: share(sb, t), sizeNormalised: true, pct: true })),
  ];
  return { rows, summary, linksAdded, linksRemoved };
}
