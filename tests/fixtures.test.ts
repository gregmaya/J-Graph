import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyse, parseProject, summaries, visibility } from '../src/lib/graph';

const dir = join(import.meta.dirname, '..', 'fixtures');
const files: string[] = readdirSync(dir).filter((f: string) => f.endsWith('.json'));

const close = (actual: number | null, expected: number | string | null) => {
  if (expected === null) return expect(actual).toBeNull();
  if (expected === 'inf') return expect(actual).toBe(Infinity);
  expect(actual).not.toBeNull();
  expect(actual!).toBeCloseTo(expected as number, 5);
};

describe.each(files)('fixture %s', (file: string) => {
  const fx = JSON.parse(readFileSync(join(dir, file), 'utf8'));
  const p = parseProject(JSON.stringify(fx.project));
  const a = analyse(p);
  const v = visibility(p);

  it('matches per-space measures', () => {
    for (const [id, e] of Object.entries<any>(fx.expected.nodes)) {
      const m = a.nodes.get(id)!;
      expect(m, id).toBeDefined();
      expect(m.componentSize, `${id} k`).toBe(e.component_size);
      expect(m.depth, `${id} depth`).toBe(e.depth);
      expect(m.td, `${id} td`).toBe(e.td);
      close(m.md, e.md);
      close(m.ra, e.ra);
      close(m.rra, e.rra);
      close(m.integration, e.integration);
      expect(m.type, `${id} type`).toBe(e.type);
      expect(v.count.get(id), `${id} visibility`).toBe(e.visibility);
      expect(v.viewOutside.get(id), `${id} view outside`).toBe(e.view_outside);
    }
  });

  it('matches the graph-wide summary', () => {
    const s = summaries(p, a, v)[0];
    const e = fx.expected.summary;
    expect(s.spaces).toBe(e.spaces);
    expect(s.accessLinks).toBe(e.access_links);
    expect(a.components.length).toBe(e.components);
    expect(s.maxDepth).toBe(e.max_depth);
    close(s.meanMd, e.mean_md);
    close(s.meanIntegration, e.mean_integration);
    expect(s.types).toEqual(e.types);
    expect(s.visualRelations).toBe(e.visual_relations);
    expect(s.viewOutside).toBe(e.spaces_with_view_outside);
  });

  if (fx.expected_count_self) {
    it('adds one per space when "count itself" is on', () => {
      const v2 = visibility({ ...p, settings: { ...p.settings, countSelf: true } });
      for (const [id, n] of Object.entries(fx.expected_count_self)) expect(v2.count.get(id)).toBe(n);
    });
  }
});

describe('Casa Río Frío', () => {
  const fx = JSON.parse(readFileSync(join(dir, 'casa-rio-frio.json'), 'utf8'));
  const p = parseProject(JSON.stringify(fx.project));
  it('has 21 spaces and 26 access links', () => {
    expect(p.nodes.length).toBe(21);
    expect(p.links.length).toBe(26);
  });
  it('types C as A, G, I, J, R (pruning rule)', () => {
    const a = analyse(p);
    const c = [...a.nodes.values()].filter((m) => m.type === 'C').map((m) => m.id).sort();
    expect(c).toEqual(['A', 'G', 'I', 'J', 'R']);
  });
  it('uses the exterior as default origin', () => {
    const a = analyse({ ...p, origins: [] });
    expect(a.origins).toEqual(['X']);
    expect(a.usedDefaultOrigin).toBe(true);
  });
});
