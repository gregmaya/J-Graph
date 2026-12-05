# J-Graph

A small, free, browser-based tool for drawing a building's access graph over its plan and reading the basic Space Syntax measures from it: justified graphs (J-graphs), depth, mean depth, RA, RRA, integration and A–D space types, with an experimental layer of visual links.

**Open the tool:** https://gregmaya.github.io/J-Graph/ (home page) · [straight to the tool](https://gregmaya.github.io/J-Graph/#/app) · [Casa Río Frío example](https://gregmaya.github.io/J-Graph/#/example/casa-rio-frio) · [Methods](https://gregmaya.github.io/J-Graph/#/methods)

Everything runs in your browser. Plan images are never uploaded.

## What's here

| Path | What |
|---|---|
| `src/` | The web app (Svelte 5, TypeScript, SVG). `src/lib/graph/` is the pure graph module with all the maths. |
| `src/lib/strings.ts` | Every interface string, ready for a Spanish version. |
| `python/jgraph/` | Python companion (NetworkX): loads a `.jgraph.json`, computes every measure, draws a J-graph. |
| `notebooks/jgraph_walkthrough.ipynb` | Casa Río Frío walkthrough, runnable in [Colab](https://colab.research.google.com/github/gregmaya/J-Graph/blob/main/notebooks/jgraph_walkthrough.ipynb). |
| `fixtures/` | Shared test graphs with expected values; both the TypeScript and the Python tests check against them. `fixtures/generate.py` regenerates them from plain NetworkX. |
| `examples/` | Built-in example projects. |
| `docs/superpowers/` | Design brief and implementation plan. |
| `notebooks/archive/` | The original 2022 notebook. |

## Develop

```bash
npm install
npm run dev        # http://localhost:5173/J-Graph/
npm test           # graph module + fixture cross-check
npm run check      # type check
npm run build      # static site in dist/
```

Python companion:

```bash
pip install -e "python[test]"
pytest python
```

Deploys to GitHub Pages from `main` via `.github/workflows/pages.yml` (repo Settings → Pages → Source: GitHub Actions).

## Licence

MIT
