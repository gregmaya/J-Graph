import { describe, expect, it } from 'vitest';
import { analyse, clampCrop, floorOf, floorRect, isVertical, parseProject, serialiseProject, summaries, visibility } from '../src/lib/graph';

const IMG = 'data:image/png;base64,AAAA';

describe('legacy single plan', () => {
  it('becomes one image and one floor, and every space sits on it', () => {
    const p = parseProject(
      JSON.stringify({ format: 1, plan: { image: IMG, width: 800, height: 400 }, nodes: [{ id: 'a' }, { id: 'b' }], links: [{ a: 'a', b: 'b' }] }),
    );
    expect(p.plan).toBeNull();
    expect(p.images).toEqual([{ id: 'img1', image: IMG, width: 800, height: 400 }]);
    expect(p.floors).toEqual([{ id: 'f1', name: 'Floor 1', imageId: 'img1', crop: null }]);
    expect(p.nodes.every((n) => n.floor === 'f1')).toBe(true);
    expect(floorRect(p, p.floors[0])).toEqual({ x: 0, y: 0, w: 800, h: 400 });
  });

  it('a project with no plan still has one floor', () => {
    const p = parseProject(JSON.stringify({ format: 1, nodes: [], links: [] }));
    expect(p.floors.length).toBe(1);
    expect(p.images).toEqual([]);
  });
});

describe('floors', () => {
  const raw = {
    format: 1,
    images: [{ id: 'sheet', image: IMG, width: 766, height: 487 }],
    floors: [
      { id: 'main', name: 'Main', imageId: 'sheet', crop: { x: 10, y: 25, w: 345, h: 440 } },
      { id: 'up', name: 'Upper', imageId: 'sheet', crop: { x: 358, y: 0, w: 408, h: 487 } },
    ],
    nodes: [
      { id: 'x', exterior: true, floor: 'main' },
      { id: 'a', floor: 'main' },
      { id: 'b', floor: 'main' },
      { id: 'r', floor: 'up' },
      { id: 's', floor: 'up' },
      { id: 'q', floor: 'nowhere' },
    ],
    links: [
      { a: 'x', b: 'a' },
      { a: 'a', b: 'b' },
      { a: 'b', b: 'r' },
      { a: 'r', b: 's' },
      { a: 'a', b: 'q' },
    ],
  };
  const p = parseProject(JSON.stringify(raw));

  it('two floors can share one image with different crops', () => {
    expect(p.images.length).toBe(1);
    expect(floorRect(p, p.floors[1])).toEqual({ x: 358, y: 0, w: 408, h: 487 });
  });

  it('a space on an unknown floor goes to the first floor', () => {
    expect(floorOf(p, p.nodes.find((n) => n.id === 'q')!)).toBe('main');
  });

  it('a link between floors is vertical, and is an ordinary access link in the analysis', () => {
    const byId = (id: string) => p.nodes.find((n) => n.id === id);
    expect(isVertical(p, byId('b'), byId('r'))).toBe(true);
    expect(isVertical(p, byId('a'), byId('b'))).toBe(false);
    const a = analyse(p);
    expect(a.nodes.get('s')!.depth).toBe(4); // x → a → b → r → s, across the stair
    expect(a.components.length).toBe(1);
  });

  it('floors do not change any measure', () => {
    const flat = parseProject(JSON.stringify({ ...raw, floors: undefined, images: undefined }));
    const m1 = [...analyse(p).nodes.values()];
    const m2 = [...analyse(flat).nodes.values()];
    expect(m1).toEqual(m2);
  });

  it('summarises each floor, leaving out the exterior and the stair link', () => {
    const s = summaries(p, analyse(p), visibility(p));
    const up = s.find((x) => x.key === 'floor:up')!;
    const main = s.find((x) => x.key === 'floor:main')!;
    expect(up.spaces).toBe(2);
    expect(up.accessLinks).toBe(1); // r–s only
    expect(main.spaces).toBe(3); // a, b, q (not x)
  });

  it('round-trips floors, images and crops', () => {
    const q = parseProject(serialiseProject(p));
    expect(q.floors).toEqual(p.floors);
    expect(q.images).toEqual(p.images);
    expect(q.nodes).toEqual(p.nodes);
  });

  it('drops bad crops and images that are not data URLs', () => {
    const q = parseProject(
      JSON.stringify({
        ...raw,
        images: [...raw.images, { id: 'evil', image: 'javascript:alert(1)', width: 1, height: 1 }],
        floors: [{ ...raw.floors[0], crop: { x: 0, y: 0, w: -5, h: 10 } }, { ...raw.floors[1], imageId: 'evil' }],
      }),
    );
    expect(q.images.map((i) => i.id)).toEqual(['sheet']);
    expect(q.floors[0].crop).toBeNull();
    expect(q.floors[1].imageId).toBeNull();
  });
});

describe('clampCrop', () => {
  it('keeps the crop inside the image and positive', () => {
    expect(clampCrop({ x: -10, y: 5, w: 2000, h: 50 }, { width: 800, height: 400 })).toEqual({ x: 0, y: 5, w: 800, h: 50 });
    expect(clampCrop({ x: 100, y: 100, w: -50, h: -20 }, { width: 800, height: 400 })).toEqual({ x: 50, y: 80, w: 50, h: 20 });
  });
});

describe('attribution', () => {
  it('round-trips and drops unsafe urls', () => {
    const p = parseProject(
      JSON.stringify({
        format: 1,
        nodes: [],
        links: [],
        attribution: { text: 'ResPlan, CC BY 4.0', licence: 'CC-BY-4.0', source: { name: 'ResPlan', url: 'javascript:alert(1)' }, sample: 'x' },
      }),
    );
    expect(p.attribution).toEqual({ text: 'ResPlan, CC BY 4.0', licence: 'CC-BY-4.0', source: { name: 'ResPlan' }, sample: 'x' });
    expect(parseProject(serialiseProject(p)).attribution).toEqual(p.attribution);
    expect(parseProject(JSON.stringify({ format: 1, nodes: [], links: [], attribution: { text: '' } })).attribution).toBeUndefined();
  });
});

describe('node names', () => {
  it('keeps an optional full name, drops an empty one', () => {
    const p = parseProject(
      JSON.stringify({ format: 1, nodes: [{ id: 'a', label: 'SOL', name: ' Sol ' }, { id: 'b', name: '' }], links: [] }),
    );
    expect(p.nodes[0].name).toBe('Sol');
    expect('name' in p.nodes[1]).toBe(false);
  });
});
