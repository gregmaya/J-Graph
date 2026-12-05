/** Project document, `.jgraph.json` format 1. */
export type LinkKind = 'access' | 'visual';
export type ColourBy = 'group' | 'integration' | 'depth' | 'none';

export interface GNode {
  id: string;
  label: string;
  x: number;
  y: number;
  group: string | null;
  exterior?: boolean;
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
  plan: Plan | null;
  /** The active scenario's graph. Tools that know nothing of scenarios read these. */
  nodes: GNode[];
  links: GLink[];
  groups: Group[];
  origins: string[];
  settings: Settings;
  /** Optional. All scenarios; the entry for `activeScenario` mirrors the top-level graph. */
  scenarios?: Scenario[];
  activeScenario?: string;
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
