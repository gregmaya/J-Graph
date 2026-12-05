import { describe, expect, it } from 'vitest';
import {
  allScenarios,
  analyse,
  compare,
  emptyProject,
  integrationPercentile,
  meanDepthFromOrigins,
  parseProject,
  scenarioProject,
  serialiseProject,
  type GLink,
  type Project,
} from '../src/lib/graph';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function proj(edges: [string, string][], extra: Partial<Project> = {}): Project {
  const p = emptyProject('t');
  const ids = new Set(edges.flat());
  p.nodes = [...ids].map((id) => ({ id, label: id, x: 0, y: 0, group: null, ...(id === 'x' ? { exterior: true } : {}) }));
  p.links = edges.map(([a, b]) => ({ a, b, kind: 'access' }) as GLink);
  return { ...p, ...extra };
}

describe('integration percentile', () => {
  it('ranks spaces 0–100 within their own scenario, ties share a rank, exterior excluded', () => {
    // star: hub h (∞), leaves tie
    const p = proj([['h', 'a'], ['h', 'b'], ['h', 'c'], ['c', 'd']]);
    const pct = integrationPercentile(p, analyse(p));
    expect(pct.get('h')).toBe(100);
    expect(pct.get('a')).toBe(pct.get('b'));
    expect(pct.get('d')).toBe(0);
    const q = proj([['x', 'a'], ['a', 'b'], ['b', 'c']]);
    expect(integrationPercentile(q, analyse(q)).get('x')).toBeNull();
  });
});

describe('mean depth from origins', () => {
  it('divides by k − m (the origins sit at depth 0)', () => {
    const p = proj([['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e']], { origins: ['a', 'e'] });
    expect(meanDepthFromOrigins(p, analyse(p))).toBeCloseTo((1 + 2 + 1) / 3);
  });
  it('gives 56/20 = 2.8 for Casa Río Frío from the exterior', () => {
    const fx = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'fixtures', 'casa-rio-frio.json'), 'utf8'));
    const p = parseProject(JSON.stringify(fx.project));
    expect(meanDepthFromOrigins(p, analyse(p))).toBeCloseTo(2.8);
  });
});

describe('compare', () => {
  const A = proj([['x', 'a'], ['a', 'b'], ['b', 'c']]);
  const B = proj([['x', 'a'], ['a', 'b'], ['b', 'c'], ['c', 'x'], ['c', 'd']]);
  const c = compare(A, B);
  const row = (id: string) => c.rows.find((r) => r.id === id)!;

  it('finds added spaces and changed links', () => {
    expect(row('d').status).toBe('added');
    expect(row('d').a).toBeNull();
    expect(c.linksAdded.map((l) => l.join('-')).sort()).toEqual(['c-d', 'c-x']);
    expect(c.linksRemoved).toEqual([]);
    expect(row('c').status).toBe('changed');
    expect(row('a').status).toBe('same');
  });

  it('differences equal B − A of each scenario’s own measures', () => {
    const ia = analyse(A).nodes.get('b')!.integration!;
    const ib = analyse(B).nodes.get('b')!.integration!;
    expect(row('b').dIntegration).toBeCloseTo(ib - ia);
    expect(row('c').dDepth).toBe(1 - 3);
    expect(row('b').typeChanged).toBe(true); // B in a tree, C on the ring
  });

  it('gives type counts as shares so different sizes compare', () => {
    const shares = c.summary.filter((s) => s.key.startsWith('type'));
    expect(shares.reduce((s, x) => s + x.a!, 0)).toBeCloseTo(1);
    expect(shares.reduce((s, x) => s + x.b!, 0)).toBeCloseTo(1);
    expect(c.summary.find((s) => s.key === 'spaces')!.sizeNormalised).toBe(false);
    expect(c.summary.find((s) => s.key === 'meanIntegration')!.sizeNormalised).toBe(true);
  });

  it('removed spaces show as removed', () => {
    const back = compare(B, A);
    expect(back.rows.find((r) => r.id === 'd')!.status).toBe('removed');
    expect(back.linksRemoved.length).toBe(2);
  });
});

describe('scenarios in the project file', () => {
  it('a project without scenarios has one, "Base"', () => {
    const s = allScenarios(proj([['a', 'b']]));
    expect(s.length).toBe(1);
    expect(s[0].name).toBe('Base');
  });

  it('round-trips, with the active entry taken from the top-level graph', () => {
    const p = proj([['a', 'b']]);
    p.scenarios = [
      { id: 'base', name: 'Base', nodes: [], links: [], origins: [] }, // stale on purpose
      { id: 's2', name: 'Option', nodes: [{ id: 'a', label: 'a', x: 0, y: 0, group: null }], links: [], origins: ['a'] },
    ];
    p.activeScenario = 'base';
    const q = parseProject(serialiseProject(p));
    expect(q.scenarios!.find((s) => s.id === 'base')!.nodes.length).toBe(2);
    expect(q.nodes.length).toBe(2);
    expect(allScenarios(q).map((s) => s.name)).toEqual(['Base', 'Option']);
    expect(scenarioProject(q, q.scenarios![1]).origins).toEqual(['a']);
  });

  it('validates every scenario', () => {
    const bad = { format: 1, nodes: [], links: [], scenarios: [{ id: 's', nodes: [{ id: 'a' }], links: [{ a: 'a', b: 'z' }] }] };
    expect(() => parseProject(JSON.stringify(bad))).toThrow('dangling-link');
  });
});

describe('comparison cross-check (fixtures/scenarios-pair.json)', () => {
  const fx = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'fixtures', 'scenarios-pair.json'), 'utf8'));
  const p = parseProject(JSON.stringify(fx.project));
  const [sa, sb] = allScenarios(p);
  const pa = scenarioProject(p, sa);
  const pb = scenarioProject(p, sb);
  const c = compare(pa, pb);
  const e = fx.expected_compare;

  it('matches integration ranks, differences and status for every space', () => {
    for (const [id, x] of Object.entries<any>(e.rows)) {
      const r = c.rows.find((row) => row.id === id)!;
      const close = (v: number | null, w: number | null) => (w === null ? expect(v).toBeNull() : expect(v!).toBeCloseTo(w, 5));
      close(r.pctA, x.pct_a);
      close(r.pctB, x.pct_b);
      close(r.dDepth, x.d_depth);
      close(r.dIntegration, x.d_integration);
      if (x.status) expect(r.status).toBe(x.status);
    }
  });

  it('matches mean depth from origins and type shares', () => {
    const md = c.summary.find((s) => s.key === 'meanDepthOrigins')!;
    expect(md.a!).toBeCloseTo(e.mean_depth_from_origins[0], 5);
    expect(md.b!).toBeCloseTo(e.mean_depth_from_origins[1], 5);
    for (const t of ['A', 'B', 'C', 'D']) expect(c.summary.find((s) => s.key === `type${t}`)!.b!).toBeCloseTo(e.type_shares_b[t], 5);
  });
});
