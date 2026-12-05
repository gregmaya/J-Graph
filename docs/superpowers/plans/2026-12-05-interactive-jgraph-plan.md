# Interactive J-Graph tool: implementation plan

Date: 2026-12-05 · Brief: `docs/superpowers/specs/2026-12-04-interactive-jgraph-design.md`

> Written by hand in the style of the superpowers *writing-plans* skill (the skill was not installed in the build session). Each task is small, ends in a passing check, and is committed on its own.

## Goal

Ship v1 of the brief: a static Svelte + TypeScript app on GitHub Pages for drawing an access graph over a plan and reading depth, MD, RA, RRA, integration and A–D space types; an experimental visual-links layer; and a NetworkX companion module and notebook that reproduce every number from shared fixtures.

## Architecture

```
/                       Vite project root (app)
  index.html
  src/
    lib/graph/          pure TypeScript, no DOM: the maths
      types.ts          Project, Node, Link, Group, Settings
      measures.ts       BFS, TD, MD, RA, RRA, integration, components
      spaceTypes.ts     pruning rule + chain exception (bridges)
      visibility.ts     visibility counts, views outside, summaries
      summary.ts        graph-wide and per-group summaries
      layout.ts         J-graph rows + barycentre ordering
      project.ts        .jgraph.json (format 1) parse / serialise / validate
      csv.ts            table, nodes and edges CSV
    lib/state/          Svelte stores: project, history (undo/redo), selection, autosave (IndexedDB)
    lib/strings.ts      every interface string (English), keyed for a later Spanish file
    lib/references.ts   bibliography
    components/         PlanView, JGraphView, Toolbar, Inspector, MeasuresTable, Summary,
                        GroupsPanel, VisualPanel, Help (? popups), MethodsPage, ReferencesPanel
    examples/casa-rio-frio.jgraph.json
  tests/                Vitest: graph module + fixtures cross-check
fixtures/               shared JSON test graphs with expected values (TS + Python read these)
python/jgraph/          NetworkX module: io, measures, types, visibility, plot
python/tests/           pytest against fixtures/
notebooks/jgraph_walkthrough.ipynb
notebooks/archive/Creating_J_graph_tool.ipynb (+ README note)
.github/workflows/ci.yml      npm test + pytest on every push/PR
.github/workflows/pages.yml   build + deploy to Pages from main
```

Key decisions (builder's calls, §10 of the brief):
- **Svelte 5, Vite, TypeScript, Vitest, pytest** (Svelte/SVG/Vite/Actions are the brief's §8 calls).
- **State:** one `Project` object in a writable store; undo/redo keeps immutable snapshots (cheap at 250 nodes). Analysis is a derived store recomputed on every change (O(k·(k+m)) BFS — ~250 × 500 steps, well under a frame).
- **Layout:** rows by depth from origins (origins at the bottom); initial order by BFS discovery, then 8 alternating barycentre sweeps (down/up) using neighbours in adjacent rows; ties keep previous order. Unreachable spaces go in a greyed row above the top. Same-row links drawn as arcs.
- **Autosave:** IndexedDB (plan images can exceed the localStorage quota).
- **Routing:** hash routes (`#/`, `#/methods`) so Pages needs no rewrite rules.
- **Narrow screens (≤ 760 px):** Plan / J-graph / Table tabs; editing tools hidden, origin picking and selection still work.
- **Infinite integration** (RA = 0, e.g. the hub of a star): shown as "∞"; fixtures store `"inf"`.
- **Visual-relations summary:** "visual relations" for a set of spaces = sum of their visibility counts; "average per space" = that sum ÷ number of spaces. Stated on the Methods page.

Brief items I follow unchanged: everything in §7 (decided by Greg) and the §8 calls as written (k − 1 divisor, exterior in per-space measures but not summaries, "count itself" off, door to exterior = view outside, one group per space, English only, Tate images out of the repo, portfolio link only).

## Tasks

### Phase 0 — scaffolding
1. Move `Creating_J_graph_tool.ipynb` to `notebooks/archive/` with a README note. Commit.
2. Scaffold Vite + Svelte 5 + TS at repo root, `base: '/J-Graph/'`, Vitest configured, `npm run build` and `npm test` pass on an empty test. Add `.gitignore`. Commit.

### Phase 1 — shared fixtures (test-first)
3. Write `fixtures/*.json` (format: `{name, nodes, links, exterior, origins, expected}`): Casa Río Frío, pure tree, single ring, two rings joined by a chain, disconnected pair. Expected values generated once with NetworkX from a throwaway script and checked by hand for the small cases (ring of 6: MD = 1.8, every space C; tree leaves A; chain middle B). Commit.

### Phase 2 — graph module (TypeScript, TDD)
4. `types.ts`, `measures.ts`: components, multi-source depth, TD/MD/RA/RRA/integration per component, n/a below k = 3. Tests: fixtures. Commit.
5. `spaceTypes.ts`: prune dead ends repeatedly; pruned → A (degree 1 in full graph) / B; remainder → C (2 links) / D (>2); chain exception via bridges in the remainder. Tests: fixtures incl. Casa Río Frío C = A, G, I, J, R; explicit chain-node test. Commit.
6. `summary.ts`: graph-wide and per-group summaries excluding the exterior. Tests. Commit.
7. `visibility.ts`: counts (access ∪ visual, + self when on), views outside, summaries. Tests incl. "turning the layer on never changes access measures". Commit.
8. `layout.ts`: rows, barycentre sweeps, unreachable row; test crossings never increase vs. initial order and that 250 random nodes lay out in < 100 ms. Commit.
9. `project.ts`, `csv.ts`: format 1 validation (reject unknown format, dangling links, duplicates, self-links), round-trip test, CSV quoting. Commit.

### Phase 3 — Python companion (TDD against the same fixtures)
10. `python/jgraph` (`io.py`, `measures.py`, `types.py`, `visibility.py`, `plot.py`), `pyproject.toml`; pytest reads `fixtures/`. Commit.

### Phase 4 — app
11. Stores: project, history (undo/redo), selection, mode; IndexedDB autosave + restore. Commit.
12. `strings.ts`, `references.ts`, base styles (white, thin black lines, monospace labels, orange headings). Commit.
13. PlanView: image load (PNG/JPEG/WebP, never uploaded), opacity, hide, blank canvas; pan/zoom; add/move/rename/delete nodes; link by drag or select-two + `L`; exterior toggle; visual-link mode. Commit.
14. JGraphView: rows, type letters (or type + visibility count), colour by group / integration / depth with legend, origin toggling, multi-origin notice, greyed unreachable, dotted visual links, "All visual relations" mini panel. Commit.
15. Inspector, GroupsPanel, MeasuresTable (sortable, two-way highlight), Summary (overall + per group), VisualPanel (experimental, count-itself setting, summary table). Commit.
16. Help popups (click-only), MethodsPage, ReferencesPanel. Commit.
17. File menu: new, open, save `.jgraph.json`, Casa Río Frío example, exports (SVG/PNG of each view, table CSV, nodes/edges CSV, JSON). Commit.
18. Responsive tabs at ≤ 760 px, view-only editing there. Commit.

### Phase 5 — notebook, CI, deploy, verify
19. `notebooks/jgraph_walkthrough.ipynb` (Colab-ready, loads the example file, runs the module, draws the J-graph). Execute it once to check. Commit.
20. `.github/workflows/ci.yml` and `pages.yml`; README with link and local dev steps. Commit.
21. End-to-end check with Playwright: load example, numbers match fixtures, toggle origins, draw a node and link, undo/redo, export files, 390 px view. Screenshots. Push branch.

## Out of scope (pipeline, §9)
Multiple floors, control/choice, second grouping axis, share-by-link, Spanish, PyPI, embed mode, side-by-side comparison.

## Open items for Greg
- ~~Casa Río Frío plan image~~ — supplied 2026-12-05 (from the 2019 workshop slides); spaces placed per the labelled plan on slide 23.
- References list to be checked against the originals before release.
- ~~Enable GitHub Pages~~ — done; the deploy workflow runs on `main`.

## Additions after v1 (2026-12-05, requested by Greg)

- **Scenarios** (pulls forward pipeline item 8): named variants of the graph on the same plan (doors, spaces, origins). Stored in the same `.jgraph.json` (`scenarios`, `activeScenario`; still `format: 1` — the top-level graph is the active scenario, so older readers keep working).
- **Comparison view**: two J-graphs on a shared scale, the plan with added/removed links, a Δ table (depth, integration, integration rank) and a summary that keeps to size-independent measures (integration, RRA, rank percentile, type shares, links per space; size-dependent rows marked †). Colour by group, integration, depth, change in rank, or none. Cross-checked by `fixtures/scenarios-pair.json` in both TypeScript and Python (`jgraph.compare`).
- **Colour by "None"** in the main view.
- **Group assignment for several spaces**: shift-drag box selection in the plan and J-graph, Ctrl/⌘-A, "assign selection" and "select members" buttons per group, and the multi-selection group menu (which previously did nothing).
- **Home page** at the site root (context, credits, references; start from the example, a new project, a file, or the autosaved project). The tool is at `#/app`.
- **Multiple floors** (pipeline item 1): `images` (loaded once, shared) and `floors` (image + non-destructive crop), `node.floor`. Older files with a single `plan` are converted to one floor on load. A stair or lift is an ordinary access link between spaces on different floors, so measures are unchanged; plans show such links as labelled stubs. Floor tabs, add/rename/reorder/delete, per-floor image and crop editor, move spaces between floors, link across floors from the inspector, colour by floor, per-floor summaries, floor columns in CSVs. Casa Río Frío is now two floors cropped from one sheet (R, S, T upstairs; stairs B–R and D–R).
