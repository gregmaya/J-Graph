/**
 * The sample library: public/samples/index.json and the files it lists.
 * Format: docs/samples.md and docs/samples.schema.json.
 */
import { parseProject, type Project } from './graph';

export interface SampleImage {
  id: string;
  path: string;
  width: number;
  height: number;
}

export interface SampleRecord {
  id: string;
  category: string;
  title: string;
  description?: string;
  source: { name: string; url?: string };
  licence: string;
  attribution: string;
  project: string;
  images: SampleImage[];
  bounds: { west: number; south: number; east: number; north: number } | null;
  projection: 'EPSG:3857' | null;
  thumbnail: string;
  stats: { spaces: number; links: number; floors: number };
  level?: 'beginner' | 'intermediate' | 'advanced';
  tags?: string[];
  rootHint?: string | null;
}

export interface SampleCategory {
  id: string;
  title: string;
  kind: 'spatial' | 'relational';
  description?: string;
  /** Tag colour (#rrggbb). */
  color?: string;
  /** The sample the home page shows for this category. */
  featured?: string;
}

export interface SampleManifest {
  version: 1;
  categories: SampleCategory[];
  samples: SampleRecord[];
}

/** 'graph': start from the provided graph. 'blank': the same plans, nothing drawn. */
export type SampleStart = 'graph' | 'blank';

export const samplesBase = () => `${import.meta.env.BASE_URL}samples/`;

export async function fetchManifest(): Promise<SampleManifest> {
  const r = await fetch(samplesBase() + 'index.json');
  if (!r.ok) throw new Error(`samples-${r.status}`);
  return r.json();
}

/**
 * Turn a sample's project file into a project: put its images in (as data URLs),
 * set the attribution from the manifest, and for a blank start keep only the plans.
 * Pure, so it can be tested without a browser.
 */
export function projectFromSample(s: SampleRecord, raw: any, imagesById: Record<string, string>, start: SampleStart): any {
  const images = s.images.map((im) => ({ id: im.id, image: imagesById[im.id], width: im.width, height: im.height }));
  const attribution = {
    text: s.attribution,
    licence: s.licence,
    source: s.source,
    sample: s.id,
    title: s.title,
  };
  const out = { ...raw, images, attribution, plan: null };
  if (start === 'blank') {
    out.nodes = [];
    out.links = [];
    out.origins = [];
    delete out.scenarios;
    delete out.activeScenario;
  }
  return out;
}

async function asDataUrl(url: string): Promise<string> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`sample-image-${r.status}`);
  const blob = await r.blob();
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result as string);
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
}

export async function loadSample(s: SampleRecord, start: SampleStart): Promise<Project> {
  const base = samplesBase();
  const [raw, ...urls] = await Promise.all([
    fetch(base + s.project).then((r) => {
      if (!r.ok) throw new Error(`sample-${r.status}`);
      return r.json();
    }),
    ...s.images.map((im) => asDataUrl(base + im.path)),
  ]);
  const imagesById = Object.fromEntries(s.images.map((im, i) => [im.id, urls[i]]));
  return parseProject(JSON.stringify(projectFromSample(s, raw, imagesById, start)));
}
