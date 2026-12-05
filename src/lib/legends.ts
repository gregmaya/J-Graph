import type { Legend } from './exporting';
import type { Project } from './graph';
import { diverging, FLOOR_PALETTE, viridisStops } from './colour';
import { fmt } from './format';
import { t } from './strings';

/** The legend that goes with a colouring, for exported sheets. */
export function colourLegend(kind: string, p: Project, min: number, max: number): Legend {
  if (kind === 'group')
    return p.groups.length ? { kind: 'swatches', label: `${t.colourGroup}:`, items: p.groups.map((g) => ({ color: g.color, label: g.name })) } : null;
  if (kind === 'floor')
    return {
      kind: 'swatches',
      label: `${t.colourFloor}:`,
      items: p.floors.map((f, i) => ({ color: FLOOR_PALETTE[i % FLOOR_PALETTE.length], label: f.name })),
    };
  if (kind === 'integration' || kind === 'depth')
    return { kind: 'scale', label: kind === 'depth' ? t.colourDepth : t.colourIntegration, min: fmt(min, 2), max: fmt(max, 2), stops: viridisStops };
  if (kind === 'change')
    return { kind: 'scale', label: t.colourChange, min: t.lessCentral, max: t.moreCentral, stops: [diverging(-1), '#ffffff', diverging(1)] };
  return null;
}

/** Key for the plan symbols: stairs, visual links, and in the comparison added/removed links. */
export function linkLegend(opts: { floors: boolean; visual: boolean; changes?: boolean }): Legend {
  const items: { color: string; label: string; line?: 'solid' | 'dashed' | 'dotted' | 'stub' }[] = [];
  if (opts.changes) {
    items.push({ color: '#e07a1f', label: t.linkAdded, line: 'solid' }, { color: '#3b6ea5', label: t.linkRemoved, line: 'dashed' });
  }
  if (opts.floors) items.push({ color: '#111', label: `${t.verticalLinks} (↕ floor · space)`, line: 'stub' });
  if (opts.visual) items.push({ color: '#111', label: t.visualLayer, line: 'dotted' });
  return items.length ? { kind: 'swatches', items } : null;
}
