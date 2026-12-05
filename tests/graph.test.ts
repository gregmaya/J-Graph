import { describe, expect, it } from 'vitest';
import {
  adjacency,
  analyse,
  bfs,
  csvCell,
  dValue,
  emptyProject,
  jLayout,
  parseProject,
  serialiseProject,
  spaceTypes,
  toCsv,
  totalCrossings,
  visibility,
  type GLink,
  type Project,
} from '../src/lib/graph';

function proj(edges: [string, string][], extra: Partial<Project> = {}): Project {
  const p = emptyProject('t');
  const ids = new Set(edges.flat());
  p.nodes = [...ids].map((id) => ({ id, label: id, x: 0, y: 0, group: null, floor: 'f1' }));
  p.links = edges.map(([a, b]) => ({ a, b, kind: 'access' }) as GLink);
  return { ...p, ...extra };
}

describe('measures', () => {
  it('Dₖ is defined only for k ≥ 3', () => {
    expect(dValue(2)).toBeNull();
    expect(dValue(3)).toBeCloseTo(0.2104, 3);
  });

  it('mean depth divides by k − 1', () => {
    const a = analyse(proj([['a', 'b'], ['b', 'c']]));
    expect(a.nodes.get('a')!.md).toBe(1.5); // (1 + 2) / 2
    expect(a.nodes.get('b')!.md).toBe(1);
  });

  it('shows n/a for RA and RRA on two-space graphs', () => {
    const m = analyse(proj([['a', 'b']])).nodes.get('a')!;
    expect(m.md).toBe(1);
    expect(m.ra).toBeNull();
    expect(m.rra).toBeNull();
    expect(m.integration).toBeNull();
  });

  it('gives infinite integration at the hub of a star', () => {
    const m = analyse(proj([['h', 'a'], ['h', 'b'], ['h', 'c']])).nodes.get('h')!;
    expect(m.ra).toBe(0);
    expect(m.integration).toBe(Infinity);
  });

  it('multi-source depth is the distance to the nearest origin', () => {
    const p = proj([['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e']], { origins: ['a', 'e'] });
    const a = analyse(p);
    expect(['a', 'b', 'c', 'd', 'e'].map((id) => a.nodes.get(id)!.depth)).toEqual([0, 1, 2, 1, 0]);
  });

  it('a lone space has depth null when unreachable', () => {
    const p = proj([['a', 'b']], { origins: ['a'] });
    p.nodes.push({ id: 'z', label: 'z', x: 0, y: 0, group: null });
    const a = analyse(p);
    expect(a.nodes.get('z')!.depth).toBeNull();
    expect(a.components.length).toBe(2);
    expect(a.nodes.get('z')!.md).toBeNull();
  });
});

describe('space types', () => {
  it('chain between two rings is B even after pruning', () => {
    const adj = adjacency(
      ['a', 'b', 'c', 'm', 'd', 'e', 'f'],
      (
        [
          ['a', 'b'], ['b', 'c'], ['c', 'a'], ['c', 'm'], ['m', 'd'], ['d', 'e'], ['e', 'f'], ['f', 'd'],
        ] as [string, string][]
      ).map(([a, b]) => ({ a, b, kind: 'access' as const })),
    );
    const t = spaceTypes(adj);
    expect(t.get('m')).toBe('B');
    expect(t.get('c')).toBe('D');
    expect(t.get('a')).toBe('C');
  });

  it('pruned spaces with more than one link are B, dead ends A', () => {
    const t = spaceTypes(adjacency(['a', 'b', 'c', 'd'], proj([['a', 'b'], ['b', 'c'], ['b', 'd']]).links));
    expect(t.get('a')).toBe('A');
    expect(t.get('b')).toBe('B');
  });
});

describe('visual links never change access analysis', () => {
  it('measures are identical with and without visual links', () => {
    const base = proj([['a', 'b'], ['b', 'c'], ['c', 'd'], ['b', 'e']], { origins: ['a'] });
    const withVis: Project = {
      ...base,
      links: [...base.links, { a: 'a', b: 'd', kind: 'visual' }, { a: 'e', b: 'c', kind: 'visual' }],
      settings: { ...base.settings, visualLayer: true },
    };
    expect([...analyse(withVis).nodes.values()]).toEqual([...analyse(base).nodes.values()]);
    expect(visibility(withVis).count.get('a')).toBe(2);
  });
});

describe('layout', () => {
  it('puts origins in row 0 and keeps depth rows', () => {
    const p = proj([['x', 'a'], ['a', 'b'], ['a', 'c']], { origins: ['x'] });
    const a = analyse(p);
    const L = jLayout(a.adj, new Map([...a.nodes].map(([id, m]) => [id, m.depth])));
    expect(L.rows[0]).toEqual(['x']);
    expect(L.rows[2].sort()).toEqual(['b', 'c']);
  });

  it('handles 250 spaces quickly and never adds crossings', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const edges: [string, string][] = [];
    for (let i = 1; i < 250; i++) edges.push([`n${i}`, `n${Math.floor(rnd() * i)}`]);
    for (let i = 0; i < 120; i++) edges.push([`n${Math.floor(rnd() * 250)}`, `n${Math.floor(rnd() * 250)}`]);
    const p = proj(edges.filter(([a, b]) => a !== b), { origins: ['n0'] });
    const t0 = performance.now();
    const a = analyse(p);
    const depth = new Map([...a.nodes].map(([id, m]) => [id, m.depth]));
    const L = jLayout(a.adj, depth);
    const initial = jLayout(a.adj, depth, 0);
    const ms = performance.now() - t0;
    expect(L.crossings).toBeLessThanOrEqual(initial.crossings);
    expect(L.crossings).toBe(totalCrossings(a.adj, L.rows));
    expect(ms).toBeLessThan(1000);
  });

  it('bfs ignores unknown sources', () => {
    expect(bfs(new Map([['a', new Set()]]), ['zz']).size).toBe(0);
  });
});

describe('project file', () => {
  it('round-trips', () => {
    const p = proj([['a', 'b']], { origins: ['a'] });
    expect(parseProject(serialiseProject(p))).toEqual(p);
  });
  it('rejects unknown formats and dangling links', () => {
    expect(() => parseProject('{"format":2,"nodes":[],"links":[]}')).toThrow('bad-format');
    expect(() =>
      parseProject('{"format":1,"nodes":[{"id":"a"}],"links":[{"a":"a","b":"q"}]}'),
    ).toThrow('dangling-link');
    expect(() => parseProject('nope')).toThrow('not-json');
  });
  it('drops self-links and duplicates, keeps one exterior', () => {
    const p = parseProject(
      JSON.stringify({
        format: 1,
        nodes: [{ id: 'a', exterior: true }, { id: 'b', exterior: true }],
        links: [
          { a: 'a', b: 'b' },
          { a: 'b', b: 'a' },
          { a: 'a', b: 'a' },
          { a: 'a', b: 'b', kind: 'visual' },
        ],
      }),
    );
    expect(p.links.length).toBe(2);
    expect(p.nodes.filter((n) => n.exterior).length).toBe(1);
  });
  it('drops non-image plan data', () => {
    const p = parseProject(JSON.stringify({ format: 1, nodes: [], links: [], plan: { image: 'javascript:x' } }));
    expect(p.plan).toBeNull();
  });
});

describe('csv', () => {
  it('quotes and formats', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell(Infinity)).toBe('inf');
    expect(csvCell(null)).toBe('');
    expect(toCsv(['x'], [[1.23456789]])).toBe('x\r\n1.234568\r\n');
  });
});
