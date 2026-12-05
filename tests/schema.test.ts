import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import { emptyProject, parseProject, serialiseProject } from '../src/lib/graph';

const root = join(import.meta.dirname, '..');
const schema = JSON.parse(readFileSync(join(root, 'docs', 'jgraph.schema.json'), 'utf8'));
const validate = new Ajv2020({ allErrors: true, strict: false }).compile(schema);
const check = (doc: unknown) => {
  const okay = validate(doc);
  expect(okay, JSON.stringify(validate.errors, null, 1)).toBe(true);
};

describe('docs/jgraph.schema.json', () => {
  it('accepts the built-in example as shipped', () => {
    check(JSON.parse(readFileSync(join(root, 'examples', 'casa-rio-frio.jgraph.json'), 'utf8')));
  });

  const fixtures = readdirSync(join(root, 'fixtures')).filter((f) => f.endsWith('.json'));
  it.each(fixtures)('accepts fixture %s (an older, plan-based file)', (f) => {
    check(JSON.parse(readFileSync(join(root, 'fixtures', f), 'utf8')).project);
  });

  it.each(fixtures)('accepts what the app saves after opening %s', (f) => {
    check(JSON.parse(serialiseProject(parseProject(readFileSync(join(root, 'fixtures', f), 'utf8')))));
  });

  it('accepts a new empty project and the example after a round trip', () => {
    check(JSON.parse(serialiseProject(emptyProject())));
    const ex = readFileSync(join(root, 'examples', 'casa-rio-frio.jgraph.json'), 'utf8');
    check(JSON.parse(serialiseProject(parseProject(ex))));
  });

  it('rejects unknown keys and bad values', () => {
    expect(validate({ format: 2, nodes: [], links: [] })).toBe(false);
    expect(validate({ format: 1, nodes: [{ id: 'a', colour: 'red' }], links: [] })).toBe(false);
    expect(validate({ format: 1, nodes: [], links: [{ a: 'a', b: 'b', kind: 'door' }] })).toBe(false);
    expect(validate({ format: 1, nodes: [], links: [], images: [{ id: 'i', image: 'http://x/y.png', width: 1, height: 1 }] })).toBe(false);
  });
});
