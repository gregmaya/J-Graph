import type { Project, Scenario } from './types';

export const BASE_ID = 'base';

/** All scenarios, with the active one taken from the top-level graph (always current). */
export function allScenarios(p: Project): Scenario[] {
  const active: Scenario = {
    id: p.activeScenario ?? BASE_ID,
    name: p.scenarios?.find((s) => s.id === (p.activeScenario ?? BASE_ID))?.name ?? 'Base',
    nodes: p.nodes,
    links: p.links,
    origins: p.origins,
  };
  if (!p.scenarios?.length) return [active];
  return p.scenarios.map((s) => (s.id === active.id ? active : s));
}

/** A stand-alone project for one scenario (shared plan, groups and settings). */
export function scenarioProject(p: Project, s: Scenario): Project {
  return {
    format: 1,
    name: p.name,
    plan: null,
    images: p.images,
    floors: p.floors,
    nodes: s.nodes,
    links: s.links,
    groups: p.groups,
    origins: s.origins,
    settings: p.settings,
  };
}
