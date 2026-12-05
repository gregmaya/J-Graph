/** Pan and zoom state for an SVG, as a viewBox. */
export class Viewport {
  x = $state(0);
  y = $state(0);
  w = $state(1000);
  h = $state(700);

  get viewBox() {
    return `${this.x} ${this.y} ${this.w} ${this.h}`;
  }

  set(x: number, y: number, w: number, h: number) {
    this.x = x;
    this.y = y;
    this.w = Math.max(w, 1);
    this.h = Math.max(h, 1);
  }

  fit(minX: number, minY: number, maxX: number, maxY: number, pad = 40) {
    this.set(minX - pad, minY - pad, maxX - minX + 2 * pad, maxY - minY + 2 * pad);
  }

  zoomAt(px: number, py: number, factor: number) {
    const w = this.w * factor;
    const h = this.h * factor;
    this.set(px - (px - this.x) * factor, py - (py - this.y) * factor, w, h);
  }

  zoomCentre(factor: number) {
    this.zoomAt(this.x + this.w / 2, this.y + this.h / 2, factor);
  }
}

/** Client (screen) coordinates to SVG user coordinates. */
export function toSvg(svg: SVGSVGElement, clientX: number, clientY: number) {
  const m = svg.getScreenCTM();
  if (!m) return { x: 0, y: 0 };
  const pt = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
  return { x: pt.x, y: pt.y };
}

/** Wheel zoom and background drag-to-pan. Returns a cleanup function. */
export function attachPanZoom(svg: SVGSVGElement, vp: Viewport, canPan: (e: PointerEvent) => boolean) {
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const p = toSvg(svg, e.clientX, e.clientY);
    vp.zoomAt(p.x, p.y, Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
  };
  let start: { x: number; y: number; vx: number; vy: number; id: number } | null = null;
  const onDown = (e: PointerEvent) => {
    if (!canPan(e)) return;
    start = { x: e.clientX, y: e.clientY, vx: vp.x, vy: vp.y, id: e.pointerId };
    svg.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return;
    const r = svg.getBoundingClientRect();
    const scale = Math.max(vp.w / r.width, vp.h / r.height);
    vp.x = start.vx - (e.clientX - start.x) * scale;
    vp.y = start.vy - (e.clientY - start.y) * scale;
  };
  const onUp = () => (start = null);
  svg.addEventListener('wheel', onWheel, { passive: false });
  svg.addEventListener('pointerdown', onDown);
  svg.addEventListener('pointermove', onMove);
  svg.addEventListener('pointerup', onUp);
  svg.addEventListener('pointercancel', onUp);
  return () => {
    svg.removeEventListener('wheel', onWheel);
    svg.removeEventListener('pointerdown', onDown);
    svg.removeEventListener('pointermove', onMove);
    svg.removeEventListener('pointerup', onUp);
    svg.removeEventListener('pointercancel', onUp);
  };
}
