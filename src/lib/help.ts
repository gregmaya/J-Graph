/** Short explanations for the "?" popups. Two or three plain sentences and a source. */
export interface HelpTopic {
  title: string;
  body: string;
  cite: string[];
}

export const help: Record<string, HelpTopic> = {
  jgraph: {
    title: 'Justified graph',
    body: 'A justified graph (J-graph) redraws the access graph from one space, the root, with every other space placed in a row by how many steps away it is. It makes depth visible: a deep plan reads as a tall graph, a shallow one as a wide, flat graph. Here the root sits at the bottom and depth goes up.',
    cite: ['hillier-hanson-1984', 'hillier-hanson-graham-1987'],
  },
  depth: {
    title: 'Depth',
    body: 'The depth of a space is the least number of steps (doors or openings crossed) needed to reach it from the origin. Depth from origins is what places each space in its row of the J-graph.',
    cite: ['hillier-hanson-1984'],
  },
  origins: {
    title: 'Multiple origins',
    body: 'The classic J-graph has a single root. With several origins, each space takes its depth from the nearest one, found by a breadth-first search started from all origins at once. This is an extension, useful for buildings with several entrances; it is not the standard J-graph.',
    cite: ['hillier-hanson-1984'],
  },
  meandepth: {
    title: 'Total and mean depth',
    body: 'Total depth (TD) adds up the steps from a space to every other space. Mean depth (MD) divides TD by k − 1, the number of other spaces. A low mean depth means the space is close to everything else.',
    cite: ['hillier-hanson-1984'],
  },
  integration: {
    title: 'RA, RRA and integration',
    body: 'Relative asymmetry RA = 2(MD − 1)/(k − 2) rescales mean depth to between 0 and 1. RRA divides RA by the D-value of a diamond-shaped graph with the same number of spaces, so buildings of different sizes can be compared. Integration is 1/RRA: higher means more integrated.',
    cite: ['hillier-hanson-1984'],
  },
  types: {
    title: 'Space types A–D',
    body: 'Remove dead ends repeatedly. Spaces removed with one link are type A; those removed with more are B. Of what is left, spaces on a single ring (two links) are C and spaces where rings meet (more links) are D. A space on a chain joining two rings, but on no ring itself, is B.',
    cite: ['hillier-1996'],
  },
  visual: {
    title: 'Visual links (experimental)',
    body: 'A visual link joins two spaces that see each other but are not directly walkable. The labels then read as access type plus visibility count, e.g. B3: a B space that sees three spaces. Every access neighbour counts as visible. Visual links never change the access measures.',
    cite: [],
  },
  compare: {
    title: 'Comparing scenarios',
    body: 'Scenarios can differ in size, so the comparison uses measures that do not grow with the number of spaces. Integration is already normalised for size by the D-value. The integration rank places each space between 0 (least integrated) and 100 (most) within its own scenario. Depth is in steps, and space types are given as shares. Spaces are matched by identity, so a space keeps its row even if it is relabelled.',
    cite: ['hillier-hanson-1984'],
  },
  countself: {
    title: 'Count itself',
    body: 'Whether a space "sees itself" is debatable, so it is a setting, off by default. When on, each space adds 1 to its visibility count and gets a dotted halo (B3 becomes B4).',
    cite: [],
  },
};
