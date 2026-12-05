import { t } from './strings';

export function fmt(v: number | null | undefined, digits = 3): string {
  if (v === null || v === undefined) return t.na;
  if (!Number.isFinite(v)) return '∞';
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(digits);
}
