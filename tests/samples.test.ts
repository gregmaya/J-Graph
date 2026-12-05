import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import { parseProject } from '../src/lib/graph';
import { projectFromSample, type SampleRecord } from '../src/lib/samples';

const root = join(import.meta.dirname, '..');
const dir = join(root, 'public', 'samples');
const ajv = new Ajv2020({ allErrors: true, strict: false });
const manifestSchema = ajv.compile(JSON.parse(readFileSync(join(root, 'docs', 'samples.schema.json'), 'utf8')));
const projectSchema = ajv.compile(JSON.parse(readFileSync(join(root, 'docs', 'jgraph.schema.json'), 'utf8')));
const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));
const pngSize = (p: string) => {
  const b = readFileSync(p);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

describe('sample library (public/samples)', () => {
  it('manifest matches docs/samples.schema.json', () => {
    expect(manifestSchema(index), JSON.stringify(manifestSchema.errors)).toBe(true);
  });

  const cases: [string, SampleRecord][] = index.samples.map((s: SampleRecord) => [s.id, s]);
  it.each(cases)('%s: files, schema and loading', (_id: string, s: SampleRecord) => {
    for (const rel of [s.project, s.thumbnail, ...s.images.map((i) => i.path)]) expect(existsSync(join(dir, rel)), rel).toBe(true);
    for (const im of s.images) expect(pngSize(join(dir, im.path))).toEqual([im.width, im.height]);
    const raw = JSON.parse(readFileSync(join(dir, s.project), 'utf8'));
    expect(projectSchema(raw), JSON.stringify(projectSchema.errors)).toBe(true);
    // load as the app does: images put in as data URLs, attribution from the manifest
    const images = Object.fromEntries(s.images.map((i) => [i.id, 'data:image/png;base64,AAAA']));
    const withGraph = projectFromSample(s, raw, images, 'graph');
    const p = parseProject(JSON.stringify(withGraph));
    expect(p.nodes.length).toBe(s.stats.spaces);
    expect(p.floors.length).toBe(s.stats.floors);
    expect(p.floors.every((f) => !f.imageId || p.images.some((i) => i.id === f.imageId))).toBe(true);
    expect(p.attribution?.text).toBe(s.attribution);
    expect(p.attribution?.sample).toBe(s.id);
    const blank = parseProject(JSON.stringify(projectFromSample(s, raw, images, 'blank')));
    expect(blank.nodes.length).toBe(0);
    expect(blank.links.length).toBe(0);
    expect(blank.scenarios).toBeUndefined();
    expect(blank.floors).toEqual(p.floors);
    expect(blank.attribution).toEqual(p.attribution);
  });
});
