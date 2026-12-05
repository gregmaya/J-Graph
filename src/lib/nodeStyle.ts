import type { Analysis, Project } from './graph';
import { viridis, FLOOR_PALETTE } from './colour';
import { floorOf } from './graph';

export interface Scale {
  kind: 'group' | 'integration' | 'depth' | 'floor' | 'none';
  min: number;
  max: number;
}

export function colourScale(p: Project, a: Analysis): Scale {
  const kind = p.settings.colourBy;
  if (kind === 'group' || kind === 'none' || kind === 'floor') return { kind, min: 0, max: 0 };
  const vals: number[] = [];
  for (const n of p.nodes) {
    const m = a.nodes.get(n.id);
    if (!m) continue;
    const v = kind === 'depth' ? m.depth : m.integration;
    if (v !== null && Number.isFinite(v)) vals.push(v);
  }
  if (!vals.length) return { kind, min: 0, max: 1 };
  return { kind, min: Math.min(...vals), max: Math.max(...vals) };
}

export function nodeFill(p: Project, a: Analysis, scale: Scale, id: string): string {
  const n = p.nodes.find((x) => x.id === id);
  if (!n) return '#fff';
  if (n.exterior) return '#111111';
  if (scale.kind === 'none') return '#ffffff';
  if (scale.kind === 'floor') {
    const i = p.floors.findIndex((f) => f.id === floorOf(p, n));
    return FLOOR_PALETTE[Math.max(0, i) % FLOOR_PALETTE.length];
  }
  if (scale.kind === 'group') return p.groups.find((g) => g.id === n.group)?.color ?? '#ffffff';
  const m = a.nodes.get(id);
  const v = scale.kind === 'depth' ? m?.depth : m?.integration;
  if (v === null || v === undefined) return '#e8e8e8';
  if (!Number.isFinite(v)) return viridis(1);
  return viridis(scale.max === scale.min ? 0.5 : (v - scale.min) / (scale.max - scale.min));
}

/** Shared SVG styles, embedded in each SVG so exported files look the same. */
export const svgStyle = `
  text { font-family: ui-monospace, 'SF Mono', Menlo, Consolas, 'DejaVu Sans Mono', monospace; }
  .acc { stroke: #111; fill: none; }
  .vis { stroke: #111; fill: none; stroke-dasharray: 1.5 3.5; stroke-linecap: round; }
  .node { stroke: #111; }
  .lbl { text-anchor: middle; dominant-baseline: central; pointer-events: none; }
  .lbl.side { text-anchor: start; }
  .type { fill: #555; pointer-events: none; }
  .halo { fill: none; stroke: #111; stroke-dasharray: 1.5 3; stroke-linecap: round; }
  .origin-ring { fill: none; stroke: #e07a1f; }
  .sel-ring { fill: none; stroke: #e07a1f; }
  .faded { opacity: 0.35; }
`;

/** One scale over several graphs, so equal colours mean equal values (used by the comparison). */
export function sharedScale(kind: Scale['kind'], graphs: { p: Project; a: Analysis }[]): Scale {
  if (kind === 'group' || kind === 'none' || kind === 'floor') return { kind, min: 0, max: 0 };
  const scales = graphs.map(({ p, a }) => colourScale({ ...p, settings: { ...p.settings, colourBy: kind } }, a));
  return { kind, min: Math.min(...scales.map((s) => s.min)), max: Math.max(...scales.map((s) => s.max)) };
}
