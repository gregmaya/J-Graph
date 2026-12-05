/** Project document, `.jgraph.json` format 1. */
export type LinkKind = 'access' | 'visual';
export type ColourBy = 'group' | 'integration' | 'depth' | 'floor' | 'none';

export interface GNode {
  id: string;
  label: string;
  /** Optional full name (a station, a municipality); the label stays short. */
  name?: string;
  x: number;
  y: number;
  group: string | null;
  exterior?: boolean;
  /** Floor id. Positions are in that floor's image pixels (uncropped). */
  floor?: string;
}

export interface GLink {
  a: string;
  b: string;
  kind: LinkKind;
}

export interface Group {
  id: string;
  name: string;
  color: string;
}

export interface Attribution {
  /** The line shown to people, e.g. "ResPlan (Agour et al.), CC BY 4.0". */
  text: string;
  /** SPDX-style licence id, e.g. CC-BY-4.0. */
  licence?: string;
  source?: { name: string; url?: string };
  /** Id of the sample in the library, if the project started from one. */
  sample?: string;
  title?: string;
}

/** An image loaded once and shared by any number of floors. */
export interface PlanImage {
  id: string;
  /** data: URL; it never leaves the browser. */
  image: string;
  width: number;
  height: number;
}

export interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A floor: a plan (an image and a crop of it) on which spaces are placed. */
export interface Floor {
  id: string;
  name: string;
  imageId: string | null;
  /** Part of the image shown; null = the whole image. Non-destructive. */
  crop: Crop | null;
}

/** Legacy single plan (projects saved before floors). Read and converted to one floor. */
export interface Plan {
  /** data: URL of the image; it never leaves the browser. */
  image: string;
  width: number;
  height: number;
}

export interface Settings {
  visualLayer: boolean;
  countSelf: boolean;
  colourBy: ColourBy;
  planOpacity: number;
  planVisible: boolean;
}

/**
 * A variant of the graph on the same plan (e.g. a design option, or other entrances).
 * Spaces are matched across scenarios by node id.
 */
export interface Scenario {
  id: string;
  name: string;
  nodes: GNode[];
  links: GLink[];
  origins: string[];
}

export interface Project {
  format: 1;
  name: string;
  /** Legacy; always null once loaded (converted into `images` and `floors`). */
  plan: Plan | null;
  /** Shared by all scenarios: images and floors (bottom floor first). */
  images: PlanImage[];
  floors: Floor[];
  /** The active scenario's graph. Tools that know nothing of scenarios read these. */
  nodes: GNode[];
  links: GLink[];
  groups: Group[];
  origins: string[];
  settings: Settings;
  /** Optional. All scenarios; the entry for `activeScenario` mirrors the top-level graph. */
  scenarios?: Scenario[];
  activeScenario?: string;
  /** Where the plan (and any provided graph) came from; shown under the plan and in every export. */
  attribution?: Attribution;
}

export const DEFAULT_SETTINGS: Settings = {
  visualLayer: false,
  countSelf: false,
  colourBy: 'group',
  planOpacity: 0.45,
  planVisible: true,
};

export type SpaceType = 'A' | 'B' | 'C' | 'D';

export interface NodeMeasures {
  id: string;
  component: number;
  componentSize: number;
  /** Steps to the nearest origin; null if unreachable or no origin. */
  depth: number | null;
  td: number;
  md: number | null;
  ra: number | null;
  rra: number | null;
  /** Infinity when RRA = 0 (e.g. the hub of a star). */
  integration: number | null;
  type: SpaceType;
}

export function emptyProject(name = 'Untitled'): Project {
  return {
    format: 1,
    name,
    plan: null,
    images: [],
    floors: [{ id: 'f1', name: 'Floor 1', imageId: null, crop: null }],
    nodes: [],
    links: [],
    groups: [],
    origins: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function exteriorId(p: Project): string | null {
  return p.nodes.find((n) => n.exterior)?.id ?? null;
}
