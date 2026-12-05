/** Viridis (perceptually uniform, colour-blind safe), sampled at 9 stops. */
const VIRIDIS = ['#440154', '#472d7b', '#3b528b', '#2c728e', '#21918c', '#28ae80', '#5ec962', '#addc30', '#fde725'];

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

export function viridis(t: number): string {
  const x = Math.max(0, Math.min(1, t)) * (VIRIDIS.length - 1);
  const i = Math.min(VIRIDIS.length - 2, Math.floor(x));
  const f = x - i;
  const a = hex(VIRIDIS[i]);
  const b = hex(VIRIDIS[i + 1]);
  return '#' + a.map((v, k) => Math.round(v + (b[k] - v) * f).toString(16).padStart(2, '0')).join('');
}

export const viridisStops = VIRIDIS;

/** Black or white text, whichever reads better on the fill. */
export function inkOn(fill: string): string {
  if (!fill.startsWith('#') || fill.length < 7) return '#000';
  const [r, g, b] = hex(fill).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.22 ? '#000' : '#fff';
}

export const GROUP_PALETTE = ['#e07a1f', '#3b6ea5', '#5a9a57', '#a5486e', '#8a6d3b', '#6b5aa5', '#3a9a9a', '#b5a12a'];

/** Diverging scale for changes: blue = decrease, white = none, orange = increase. t in [−1, 1]. */
export function diverging(t: number): string {
  const x = Math.max(-1, Math.min(1, t));
  const end = x < 0 ? [59, 110, 165] : [224, 122, 31];
  const k = Math.abs(x);
  return '#' + end.map((v) => Math.round(255 + (v - 255) * k).toString(16).padStart(2, '0')).join('');
}

/** Floors, bottom to top: light to dark, distinct from the group palette. */
export const FLOOR_PALETTE = ['#f2e3c9', '#c9d8e8', '#cfe3c6', '#e6cfd9', '#ddd5c4', '#d3cde6'];
