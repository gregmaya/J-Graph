# J-Graph

A small, free, browser-based tool for drawing a building's access graph over its plans and reading the basic Space Syntax measures from it: justified graphs (J-graphs), depth, mean depth, RA, RRA, integration and A–D space types. Built for students learning Space Syntax and for architects checking their own plans.

**Open it:** [home page](https://gregmaya.github.io/J-Graph/) · [straight to the tool](https://gregmaya.github.io/J-Graph/#/app) · [Casa Río Frío example](https://gregmaya.github.io/J-Graph/#/example/casa-rio-frio) · [Methods](https://gregmaya.github.io/J-Graph/#/methods)

Everything runs in your browser. Plan images are never uploaded.

## What it does

- **Draw** spaces and the links you can walk between over a plan image (PNG, JPEG, WebP), or on a blank canvas. Undo and redo everything; the project autosaves in the browser.
- **Read** the J-graph from one or several origins, and per-space depth, total and mean depth, RA, RRA, integration and A–D space type, each explained in a "?" popup and defined on the Methods page.
- **Group** spaces (one group each), and colour by group, integration, depth, floor or nothing.
- **Floors:** one plan per floor, cropped from shared images; stairs and lifts are ordinary links between floors, so the measures stay those of one building.
- **Scenarios:** variants of the graph (a door closed, a space added, other entrances), compared side by side with size-independent measures.
- **Visual links** (experimental): spaces that see each other, as in a study of topological intervisibility at Tate Modern.
- **Export** figures (SVG, PNG: J-graph, plan, all floors on one sheet, comparison sheets) and data (CSV: measures, summaries, nodes, links, comparison), or the project file for Python.

## Routes

| Address | What |
|---|---|
| `#/` | Home page: context, credits, references, three samples to learn from; open the example, a new project, a file, or continue. |
| `#/app` | The tool. |
| `#/example/casa-rio-frio` | The tool, with the example loaded. |
| `#/methods` | Every formula and algorithm choice. |
| `#/samples` | The tool, with the sample library panel open (File → Load a sample…). |
| `#/app/sample/<id>` | The tool, with that sample and its graph loaded (ids in `public/samples/index.json`). |
| `#/embed` | A small, view-only version for embedding (below). |
| `#/embed/mini` | The smallest embed: one J-graph you re-root by clicking (below). |

## Embedding

`#/embed` is a compact J-Graph on the Casa Río Frío example: plan and J-graph side by side (tabs when narrow), scenarios, floors, pick origins, colour by, comparison and the measures drawer, but no editing. It never reads or writes the browser's saved project, so embedding it on the same site as the tool can't overwrite a visitor's work.

```html
<iframe
  src="https://gregmaya.github.io/J-Graph/#/embed"
  title="J-Graph: Casa Río Frío"
  style="width: 100%; height: 560px; border: 1px solid #ddd"
  loading="lazy"></iframe>
```

### The mini embed

`#/embed/mini` is for a column of prose (about 340 px wide and up). It teaches one thing: a justified graph changes when you change where you stand. It shows Casa Río Frío's base scenario as a J-graph coloured by integration, with a small plan inset (behind a "Plan" button when the frame is narrow or square). Clicking or tapping a space, in the J-graph or the plan, makes it the single origin, and the graph re-lays itself out from there (instantly with reduced motion). Tab and Enter work too. There's a "Back to the entrance" button and one link, to the full tool. Like `#/embed`, it never touches the saved project; it's a separate, smaller bundle that doesn't load the tool at all. `#/embed/mini?origin=C` starts from another space.

```html
<iframe
  src="https://gregmaya.github.io/J-Graph/#/embed/mini"
  title="J-Graph: Casa Río Frío"
  style="width: 100%; aspect-ratio: 4 / 3; border: 0"></iframe>
```

Stills of its first state, for a page that loads the iframe on click, are at `/J-Graph/embed/poster-desktop.png` (1200 × 900) and `/J-Graph/embed/poster-phone.png` (800 × 800). Regenerate them with `npm run poster` after a design change, and commit them.

## What's here

| Path | What |
|---|---|
| `src/` | The web app (Svelte 5, TypeScript, SVG). `src/lib/graph/` is the pure graph module with all the maths; `src/lib/state.svelte.ts` the editor state. |
| `src/lib/strings.ts` | Interface strings, for a later Spanish version (see the roadmap for what isn't there yet). |
| `python/jgraph/` | Python companion (NetworkX): loads a `.jgraph.json`, computes every measure, compares scenarios, summarises per group or floor, draws a J-graph. |
| `notebooks/jgraph_walkthrough.ipynb` | Casa Río Frío walkthrough, runnable in [Colab](https://colab.research.google.com/github/gregmaya/J-Graph/blob/main/notebooks/jgraph_walkthrough.ipynb). |
| `fixtures/` | Shared test graphs with expected values, generated independently from plain NetworkX by `fixtures/generate.py`; both the TypeScript and the Python tests check against them. |
| `examples/` | The built-in example (two floors, two scenarios) and its plan image. |
| `public/samples/`, `python/samples/` | The sample library and the scripts that build it ([docs/samples.md](docs/samples.md)). |
| `tests/` | Unit tests (Vitest) and `tests/e2e/` browser tests (Playwright). |
| `docs/file-format.md`, `docs/jgraph.schema.json` | The project file format, in words and as JSON Schema. |
| `docs/ROADMAP.md` | What's left and what's next. |
| `docs/superpowers/` | Design brief and implementation plan. |
| `notebooks/archive/` | The original 2022 notebook. |

## Develop

```bash
npm install
npm run dev        # http://localhost:5173/J-Graph/
npm test           # unit tests: graph module, fixtures cross-check, file schema
npm run check      # type check (app and browser tests)
npm run test:e2e   # browser tests against a production build (needs Playwright's Chromium)
npm run build      # static site in dist/
```

The browser tests use `@playwright/test`, pinned to a fixed version. On a new machine, install its browser once with `npx playwright install chromium`.

Python companion:

```bash
pip install -e "python[test]"
pytest python
```

Sample library (build-time scripts; outputs are committed):

```bash
pip install -e "python[samples]"
cd python && python -m samples build canon   # or: index, check
```

CI (`.github/workflows/ci.yml`) runs the type check, unit tests, build, browser tests and Python tests on every push. Pushes to `main` deploy to GitHub Pages (`.github/workflows/pages.yml`).

## Licence

MIT
