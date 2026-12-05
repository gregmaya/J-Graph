import type { Attribution } from './graph';

/** Downloads and figure export. Everything happens in the browser. */
export function download(name: string, data: Blob | string, type = 'text/plain') {
  const blob = typeof data === 'string' ? new Blob([data], { type }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A standalone SVG string of what is currently in view, without interface-only marks. */
export function svgString(svg: SVGSVGElement): { text: string; width: number; height: number } {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll('[data-ui]').forEach((el) => el.remove());
  const vb = svg.viewBox.baseVal;
  const width = Math.round(vb.width);
  const height = Math.round(vb.height);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.removeAttribute('class');
  clone.removeAttribute('style');
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg.setAttribute('x', String(vb.x));
  bg.setAttribute('y', String(vb.y));
  bg.setAttribute('width', String(vb.width));
  bg.setAttribute('height', String(vb.height));
  bg.setAttribute('fill', '#ffffff');
  const style = clone.querySelector('style');
  clone.insertBefore(bg, style ? style.nextSibling : clone.firstChild);
  return { text: '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone), width, height };
}

/** PNGs are rendered at least 2× and at least ~2400 px on the long side, at most 8000 px. */
export async function svgToPng(svgText: string, width: number, height: number, scale = 2): Promise<Blob> {
  const max = 8000;
  const s = Math.min(Math.max(scale, 2400 / Math.max(width, height)), max / Math.max(width, height));
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('svg-render'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * s);
    canvas.height = Math.round(height * s);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function slug(name: string) {
  return (
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'project'
  );
}

export function readFile(file: File, as: 'text' | 'dataURL'): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    if (as === 'text') r.readAsText(file);
    else r.readAsDataURL(file);
  });
}

export function imageSize(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });
}

// --- sheets: several drawings side by side, with titles and a legend ------------------------

export type Legend =
  | { kind: 'scale'; label: string; min: string; max: string; stops: string[] }
  | { kind: 'swatches'; label?: string; items: { color: string; label: string; line?: 'solid' | 'dashed' | 'dotted' | 'stub' }[] }
  | null;

export interface SheetPart {
  /** Output of svgString(). */
  svg: { text: string; width: number; height: number };
  title: string;
}

const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FONT = "ui-monospace, 'SF Mono', Menlo, Consolas, 'DejaVu Sans Mono', monospace";

/** Prefix every id (and its url(#…) / href="#…" uses) so parts can share one document. */
function uniquifyIds(svg: string, prefix: string): string {
  const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  let out = svg;
  for (const id of new Set(ids)) {
    const safe = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out
      .replace(new RegExp(`(\\sid=")${safe}(")`, 'g'), `$1${prefix}${id}$2`)
      .replace(new RegExp(`url\\(#${safe}\\)`, 'g'), `url(#${prefix}${id})`)
      .replace(new RegExp(`(href=")#${safe}(")`, 'g'), `$1#${prefix}${id}$2`);
  }
  return out;
}

function legendSvg(legend: Legend, x: number, y: number): { svg: string; height: number } {
  if (!legend) return { svg: '', height: 0 };
  if (legend.kind === 'scale') {
    const gid = `lg${Math.random().toString(36).slice(2, 8)}`;
    const stops = legend.stops.map((c, i) => `<stop offset="${(i / (legend.stops.length - 1)) * 100}%" stop-color="${c}"/>`).join('');
    return {
      height: 22,
      svg:
        `<defs><linearGradient id="${gid}">${stops}</linearGradient></defs>` +
        `<g font-family="${FONT}" font-size="11" fill="#333">` +
        `<text x="${x}" y="${y + 11}">${esc(legend.label)}</text>` +
        `<text x="${x + 150}" y="${y + 11}" text-anchor="end">${esc(legend.min)}</text>` +
        `<rect x="${x + 156}" y="${y + 3}" width="120" height="9" fill="url(#${gid})" stroke="#111" stroke-width="0.8"/>` +
        `<text x="${x + 282}" y="${y + 11}">${esc(legend.max)}</text></g>`,
    };
  }
  let cx = x;
  let parts = '';
  if (legend.label) {
    parts += `<text x="${cx}" y="${y + 11}">${esc(legend.label)}</text>`;
    cx += legend.label.length * 7 + 10;
  }
  for (const it of legend.items) {
    const dash = it.line === 'dashed' ? ' stroke-dasharray="4 3"' : it.line === 'dotted' ? ' stroke-dasharray="1.5 3" stroke-linecap="round"' : '';
    if (it.line === 'stub')
      parts += `<line x1="${cx}" y1="${y + 12}" x2="${cx + 12}" y2="${y + 3}" stroke="${it.color}" stroke-width="1.4"/><circle cx="${cx + 12}" cy="${y + 3}" r="2.5" fill="${it.color}"/>`;
    else if (it.line)
      parts += `<line x1="${cx}" y1="${y + 7}" x2="${cx + 18}" y2="${y + 7}" stroke="${it.color}" stroke-width="2.4"${dash}/>`;
    else parts += `<rect x="${cx}" y="${y + 2}" width="10" height="10" fill="${it.color}" stroke="#111" stroke-width="0.8"/>`;
    cx += it.line ? 24 : 15;
    parts += `<text x="${cx}" y="${y + 11}">${esc(it.label)}</text>`;
    cx += it.label.length * 7 + 14;
  }
  return { height: 22, svg: `<g font-family="${FONT}" font-size="11" fill="#333">${parts}</g>` };
}

/**
 * Lay drawings out in a row (scaled to a common height), with a heading, a title over each,
 * and an optional legend line. Returns a standalone SVG.
 */
export function composeSheet(
  parts: SheetPart[],
  opts: { title: string; subtitle?: string; legends?: Legend[]; panelHeight?: number; footer?: string },
): { text: string; width: number; height: number } {
  const pad = 24;
  const gap = 28;
  const panelH = opts.panelHeight ?? Math.max(...parts.map((p) => p.svg.height));
  const scaled = parts.map((p) => ({ ...p, w: (p.svg.width * panelH) / p.svg.height }));
  const width = Math.round(pad * 2 + scaled.reduce((s, p) => s + p.w, 0) + gap * (parts.length - 1));
  let y = pad;
  let body = `<text x="${pad}" y="${y + 14}" font-family="${FONT}" font-size="16" fill="#e07a1f">${esc(opts.title)}</text>`;
  y += 22;
  if (opts.subtitle) {
    body += `<text x="${pad}" y="${y + 11}" font-family="${FONT}" font-size="11" fill="#555">${esc(opts.subtitle)}</text>`;
    y += 18;
  }
  y += 10;
  let x = pad;
  scaled.forEach((p, i) => {
    body += `<text x="${x}" y="${y + 11}" font-family="${FONT}" font-size="12" fill="#111">${esc(p.title)}</text>`;
    const inner = uniquifyIds(p.svg.text.replace(/^<\?xml[^>]*>\s*/, ''), `p${i}-`).replace(
      /^<svg\b/,
      `<svg x="${x}" y="${y + 18}" width="${p.w.toFixed(1)}" height="${panelH}"`,
    );
    // the inner svg had its own width/height attributes; the first occurrence wins, so drop the old ones
    body += inner.replace(/(<svg[^>]*?)\swidth="\d+"\sheight="\d+"/, '$1');
    x += p.w + gap;
  });
  y += 18 + panelH + 14;
  for (const lg of opts.legends ?? []) {
    const l = legendSvg(lg, pad, y);
    body += l.svg;
    y += l.height;
  }
  if (opts.footer) {
    body += `<text x="${pad}" y="${y + 12}" font-family="${FONT}" font-size="11" fill="#555">${esc(opts.footer)}</text>`;
    y += 20;
  }
  const height = Math.round(y + pad - 10);
  const text =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    (opts.footer ? `<metadata>${esc(opts.footer)}</metadata>` : '') +
    `<rect width="${width}" height="${height}" fill="#fff"/>${body}</svg>`;
  return { text, width, height };
}

// --- attribution in exports ------------------------------------------------------------


/** One line for figures and CSVs: "Plan: … (CC-BY-4.0) https://…". */
export function attributionLine(a: Attribution | undefined): string {
  if (!a) return '';
  const lic = a.licence && !a.text.includes(a.licence) ? ` (${a.licence})` : '';
  return `${a.text}${lic}${a.source?.url ? ` ${a.source.url}` : ''}`;
}

/** CSV with a first comment line naming the source (read with comment="#" in pandas or R). */
export function csvWithSource(csv: string, a: Attribution | undefined): string {
  const line = attributionLine(a);
  return line ? `# Source: ${line.replace(/[\r\n]+/g, ' ')}\r\n${csv}` : csv;
}

/** A figure with a footer line below it (and the text in <metadata>), for single exports. */
export function withFooter(svg: { text: string; width: number; height: number }, footer: string) {
  if (!footer) return svg;
  const pad = Math.max(8, Math.round(svg.width / 80));
  const fs = Math.max(9, Math.round(svg.width / 70));
  const h = svg.height + fs + pad * 2;
  const inner = svg.text.replace(/^<\?xml[^>]*>\s*/, '');
  const text =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${svg.width}" height="${h}" viewBox="0 0 ${svg.width} ${h}">` +
    `<metadata>${esc(footer)}</metadata><rect width="${svg.width}" height="${h}" fill="#fff"/>` +
    inner +
    `<text x="${pad}" y="${svg.height + pad + fs * 0.8}" font-family="${FONT}" font-size="${fs}" fill="#555">${esc(footer)}</text></svg>`;
  return { text, width: svg.width, height: h };
}
