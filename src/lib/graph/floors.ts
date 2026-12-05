import type { Crop, Floor, GNode, PlanImage, Project } from './types';

export function floorOf(p: Pick<Project, 'floors'>, n: GNode): string {
  return n.floor && p.floors.some((f) => f.id === n.floor) ? n.floor : p.floors[0]?.id ?? 'f1';
}

export function imageOf(p: Pick<Project, 'images'>, f: Floor | undefined): PlanImage | null {
  return (f && f.imageId && p.images.find((i) => i.id === f.imageId)) || null;
}

/** The visible part of a floor's image: its crop, or the whole image. */
export function floorRect(p: Pick<Project, 'images'>, f: Floor | undefined): Crop | null {
  const img = imageOf(p, f);
  if (!img) return null;
  return f!.crop ?? { x: 0, y: 0, w: img.width, h: img.height };
}

/** A link is vertical when its two spaces are on different floors (a stair or a lift). */
export function isVertical(p: Pick<Project, 'floors'>, a: GNode | undefined, b: GNode | undefined): boolean {
  return !!a && !!b && floorOf(p, a) !== floorOf(p, b);
}

export function clampCrop(c: Crop, img: { width: number; height: number }): Crop {
  const x = Math.max(0, Math.min(img.width - 1, Math.round(Math.min(c.x, c.x + c.w))));
  const y = Math.max(0, Math.min(img.height - 1, Math.round(Math.min(c.y, c.y + c.h))));
  const w = Math.max(1, Math.min(img.width - x, Math.round(Math.abs(c.w))));
  const h = Math.max(1, Math.min(img.height - y, Math.round(Math.abs(c.h))));
  return { x, y, w, h };
}
