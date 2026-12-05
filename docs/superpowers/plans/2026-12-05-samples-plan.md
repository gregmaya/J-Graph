# Sample library: implementation plan

Date: 2026-12-05 · Brief: `J-Graph-samples-brief.md` (Greg, 5 Dec 2026) · Status: **proposal, for Greg to check before building**

## Goal

A library of ready-made samples, grouped by category, so people can practise access graphs and J-graphs without finding their own plans. Some samples come with a graph (explore it, or practise and compare against it); some are background only (draw it yourself). This release covers spatial categories; the format leaves room for relational ones (no background).

## What I checked before planning

- **ResPlan** (GitHub, CC BY 4.0 data, MIT code) is reachable from the build environment: `ResPlan.zip` is 100 MB (a 258 MB pickle), `split.json` lists 683 augmented plans to exclude, and `TAKEDOWN.md` commits them to tracking removed plans in `REMOVED.md`.
- ResPlan's graph has **typed edges**, and only some are access:
  - `via_door`, `via_opening` (wall-free shared boundary) and `direct` (front door ↔ room): **access links**.
  - `via_window`: rooms that see each other through an interior window, so **visual links** in J-Graph's experimental layer (optional).
  - `adjacency` (the paper's default, added by `add_adjacency_edges`, which also links rooms separated only by a wall) and `fallback` (artificial links to join isolated parts): **not access**. Use the strict `plan_to_graph` only, never `add_adjacency_edges`, and skip plans that needed a `fallback`.
  - `front_door` is its own node type, so the **exterior** can be identified.
- **Loading the pickle runs code.** Unpickling a downloaded file, or importing its `resplan_utils.py`, can execute arbitrary code, and this session's safety checks (rightly) blocked my survey of the data for that reason. The adapter must pin the exact file (SHA-256 of `ResPlan.zip`; the current one starts `f718de88…`) and run only in an isolated environment on Greg's say-so, or we find a non-pickle copy. **Step 0 below is that survey.**
- **Blocked from this cloud environment:** Zenodo (Swiss Dwellings), Wikidata SPARQL, Overpass, Natural Earth and Kaggle. Those adapters either run on Greg's machine or need the hosts added to this environment's network settings. GitHub raw files work.
- The current app has no `public/` folder; Vite serves `public/` as-is under the site base (`/J-Graph/`), so samples go in `public/samples/`.

## Design decisions (my calls; Greg to check the ones marked ✱)

1. **A sample's graph is a `.jgraph.json` project.** Same schema, same parser, no parallel format. It's written with `images: []` and floors whose `imageId` is null; on loading, the app fetches the background, adds it as an image and points the floors at it. A sample graph therefore validates against `docs/jgraph.schema.json` unchanged, and it opens in Python with `jgraph.load()` like any project.
2. **Coordinates are written in background pixels by the adapters** (for maps: Web Mercator fitted to the sample's `bounds`). This keeps the app free of projection code; the manifest keeps `bounds` and `projection` so a later live import can line up with the same backgrounds. Documented in `docs/samples.md`.
3. **Backgrounds are floors, from the start.** The manifest's `background` is a list of `{ name, path, width, height }`, one per floor (most samples have one). This matches J-Graph's floors, so Swiss Dwellings buildings can later ship several floors, and relational samples can ship none (`background: []`).
4. ✱ **Root: use the graph's own `origins`, not a separate `defaultRoot`.** The project format already has `origins` (empty = the exterior). A separate `defaultRoot` would duplicate it and could disagree with it. For background-only samples there's no node to point at, so a root there would be a *hint* only: proposed `rootHint` (a text, e.g. "the entrance at the bottom").
5. ✱ **Attribution travels with the project.** One new optional top-level key in the project format (still `format: 1`, documented and in the schema):
   ```json
   "attribution": { "sample": "resplan-03141", "title": "…", "text": "ResPlan (Agour et al.), CC BY 4.0",
                    "licence": "CC-BY-4.0", "source": { "name": "ResPlan", "url": "https://github.com/m-agour/ResPlan" } }
   ```
   Saved projects keep it, so a user's own drawing over a sample stays attributed. It's shown in a line under the plan while present, and goes into every export:
   - SVG and PNG sheets and single figures: a footer line (and `<metadata>` in SVG);
   - CSVs: ✱ a first comment line `# Source: … (CC-BY-4.0)`. Pandas and R read it with `comment="#"`; the alternative is a separate `attribution.txt` in a zip, which I think is worse.
6. **Lazy loading.** The manifest is small (titles, thumbnails, stats); a sample's graph and background are fetched only when chosen. Budget: ResPlan ~50 × (plan PNG ~40 KB + thumbnail ~8 KB + graph ~6 KB) ≈ 3 MB; each metro or territory map PNG ~300 KB. Fine for GitHub Pages.
7. **Practice and compare reuse scenarios.** The reference graph becomes a locked, hidden scenario called "Reference"; the user draws in "My graph" on the same background. "Check" maps the user's spaces onto the reference ones *by position* (see 2c below), renames them to the reference ids, and then the existing comparison view does the rest: counts, links matched, missing and extra (shown as added/removed), measures side by side, J-graphs on the same scale. No second comparison engine.

## Manifest

`public/samples/index.json`, written only by the adapters (each adapter writes its own `public/samples/<category>/manifest.part.json`; a merge step builds `index.json`, so a new category never touches app code or other categories):

```json
{
  "version": 1,
  "categories": [
    { "id": "dwellings", "title": "Everyday dwellings", "kind": "spatial" },
    { "id": "metro", "title": "Metro systems", "kind": "spatial" }
  ],
  "samples": [
    {
      "id": "resplan-03141",
      "category": "dwellings",
      "title": "Three-bedroom flat, 9 rooms",
      "source": { "name": "ResPlan", "url": "https://github.com/m-agour/ResPlan" },
      "licence": "CC-BY-4.0",
      "attribution": "ResPlan (Agour et al.), CC BY 4.0",
      "background": [{ "name": "Plan", "path": "dwellings/resplan-03141.png", "width": 1200, "height": 900 }],
      "bounds": null,
      "projection": null,
      "thumbnail": "dwellings/resplan-03141.thumb.webp",
      "graph": "dwellings/resplan-03141.jgraph.json",
      "stats": { "spaces": 10, "links": 11, "floors": 1 },
      "level": "beginner",
      "tags": ["flat", "3 bedrooms"],
      "rootHint": null
    }
  ]
}
```

- `graph` optional (background-only samples), `bounds`/`projection` only for maps (`"EPSG:3857"`, `{ "west": …, "south": …, "east": …, "north": … }` in degrees), `level` (beginner / intermediate / advanced, from the number of spaces and rings) and `tags` for the gallery's filters.
- **Schema:** `docs/samples.schema.json`. **Tests** (Vitest and pytest, both run in CI):
  - the manifest validates;
  - every `graph` file validates against `jgraph.schema.json` *and* opens with the app's parser and `jgraph.load()`;
  - every referenced file exists, and its PNG size matches `width`/`height`;
  - ids are unique, categories exist, and licences are on an allow-list (`CC-BY-4.0`, `CC0-1.0`, `ODbL-1.0`, `PDDL-1.0` / public domain, `MIT`);
  - every node of every sample graph lies inside its background (catches projection bugs).

## Adapters (`python/samples/`, built offline, outputs committed)

Shared module `python/samples/common.py`: the manifest-part writer, the `.jgraph.json` writer (through `jgraph`'s own types), a PNG renderer in J-Graph's drawing style (thin black lines, white background), a thumbnail maker, licence constants, and a checker that runs the measures on each output and refuses graphs that are disconnected (unless allowed) or have unreachable spaces. Dependencies go in an optional extra, `pip install -e "python[samples]"` (shapely, matplotlib, pillow, plus pyshp for maps), so the companion module stays light. A `Makefile`/script, `python -m samples build <category>`, re-creates any category from its pinned inputs.

Raw downloads go to a git-ignored `data/` folder; only curated outputs are committed. Every adapter records its input checksums in `public/samples/<category>/PROVENANCE.md`.

### 3a. Everyday dwellings: ResPlan (first)

- **Step 0, survey (needs Greg's OK, see above):** in an isolated environment, load the pinned pickle and measure what share of plans has a front door, needs `fallback` links, has `via_window` links, and the spread of sizes. That decides the curation thresholds below.
- **Graph:** strict `plan_to_graph`; access = `via_door` + `via_opening` + `direct`; `via_window` → visual links (included, since the layer is off by default); `adjacency` and `fallback` dropped.
  - Exterior node: placed just outside the plan, beyond the front door.
  - Space positions: `representative_point()` of each room (inside even L-shaped rooms, unlike the centroid).
  - Labels: short and readable, by type and number (`Liv`, `Kit`, `Bed1`, `Bath1`, `Hall`, `Bal`…); the full room type goes in a group (living / bedroom / wet / circulation / outdoor), so "colour by group" works out of the box.
- **Curation (deterministic, not random):** exclude augmented plans, anything in upstream `REMOVED.md`, plans without a front door, and plans whose access graph is disconnected or needed `fallback`. Then stratify by rooms × number of rings (tree-like flats vs looped ones), and pick ~50 by a fixed rule (e.g. every k-th plan in each stratum), with the ids listed in `python/samples/resplan_ids.txt` for review. Start with 10 for the first PR.
- **Render:** walls, doors (as gaps) and windows in our own style; no source images exist upstream, so there's nothing else to attribute.
- **Tests:** on two or three tiny hand-made plan dicts in the same shape (committed; no pickle in tests), check the edge-type mapping, exterior placement and that the outputs validate.

### 3b. Everyday dwellings: Swiss Dwellings (second)

- Greg downloads Zenodo 7788422 (~932 MB) to `data/`; the adapter reads `geometries.csv` (WKT in metres) with shapely.
- **Doors → links:** buffer each `opening` of subtype door by ~10 cm and intersect it with the `area` polygons on the same floor; a door touching exactly two areas is a link, and one touching a single area on the building's outline is an entrance (exterior link). Log doors touching 0 or 3+ areas rather than guess.
- **Whole floors**, with staircases and shared corridors, so a floor holds several flats; the staircase is the natural root on upper floors and the entrance on the ground floor. Since J-Graph has floors now, a few samples could be **whole buildings** (several floors, stair links between them): a later step, once single floors work.
- Anonymous stock: titles like "Apartment floor, 4 flats, 31 spaces".
- **Tests:** a tiny synthetic `geometries.csv` (two rooms and a door, a corridor and a staircase).

### 3c. Metro systems (Madrid, London, Paris, Mexico City)

- **Data:** Wikidata SPARQL for stations (with coordinates), line membership (P81 "connecting line") and adjacency (P197 "adjacent station", with the line qualifier). Results are saved as JSON in `data/` (CC0); OSM via Overpass only where Wikidata lacks coordinates, and then the sample's licence becomes ODbL with attribution.
- **Coverage report** per city (`PROVENANCE.md`): stations without coordinates, without P197, one-way adjacencies, and lines with gaps. Gaps are logged, not dropped silently; a station with no adjacency is kept as an isolated space, and the app's "disconnected" notice explains it.
- **Two samples per city:**
  - *Stations:* stations as spaces, adjacencies as links; root at a terminus or the main hub (`origins`).
  - *Lines:* lines as spaces, interchanges as links (depth = number of changes, the axial-map analogy). Positions: the mean position of each line's stations, nudged apart if they collide; the background is the same city map.
- **Size check:** London and Paris will be around 270–300 stations, a little above the ~250 the tool is tuned for. Fine for the station graph, and the line graphs are tiny (~15 lines). If London is too dense, ship the Underground only (no Overground or Elizabeth line) and say so.
- **Background:** our own render from Natural Earth (coast, rivers, lakes, boundaries) at city scale; where Natural Earth is too coarse for a city, OSM water and coastline (ODbL). Web Mercator fitted to the network's bounds plus a margin.

### 3d. Territories (Spain first)

- Cities from Natural Earth populated places (public domain), filtered by population rank; Spain's outline and borders from Natural Earth.
- Links: high-speed and main rail from OSM relations where practical (ODbL); otherwise background and city nodes only, as a "draw it yourself" sample (no graph). The first release would most likely ship the background-only version plus one with AVE lines.

### 3e. Canon buildings (folder, format and one example)

- `public/samples/canon/`, hand-made: a redrawn diagram (our own drawing, spaces and openings only) and a hand-written answer key.
- One worked example. ✱ Greg to choose; my suggestion is one of Hillier and Hanson's small house examples, redrawn as a diagram rather than copied. The Casa Río Frío example already in the tool could also be listed here, if the plan drawing's rights allow it.

## App features

### Gallery (`#/samples`)

- Reached from the home page (a third choice, "Practise on a sample") and from **File → Load sample…**.
- **Category chips:** only categories that exist appear, so an adapter adding one needs no app change. Further filters: level and "has a graph".
- **Cards:** thumbnail, title, a stats line ("10 spaces · 11 links"), the attribution line, and a "graph included" / "draw it yourself" badge.
- **Loading** offers, for samples with a graph: **Explore** (graph shown) or **Practise** (graph hidden, compare when ready). For background-only samples it just loads the background. If the current project has unsaved work, it asks first.

### Attribution

- A line under the plan ("Plan: ResPlan (Agour et al.), CC BY 4.0 ↗") whenever `attribution` is set, carried into exports as in decision 5.
- Removing the background doesn't remove the attribution (the graph positions still derive from the source); "New project" does.

### Practice and compare

1. **Practise:** the reference goes into a locked "Reference" scenario that isn't shown, and the user draws in "My graph" on the same background.
2. **Check** maps each user space to a reference space:
   - inside the same room, when the sample ships room outlines (ResPlan and Swiss Dwellings can: an optional `regions` file, polygons per node id, in background pixels);
   - otherwise, to the nearest reference space within a tolerance, matched one-to-one (Hungarian matching on distance).
   - Unmatched spaces keep their own ids.
3. The comparison view opens on Reference vs My graph, with what it already shows: spaces and links added and removed (= extra and missing), type changes, depth, integration and integration rank, and the summary. It also gets a short **score line**: "9 of 10 spaces placed · 10 of 11 links found · 1 extra", plus "Show answer".
4. The Python module gets the same mapping (`jgraph.match(reference, attempt)`) for teachers marking work in a notebook. It's covered by a shared fixture, like every measure.

### Embed

`#/embed/sample/<id>` opens any sample in the embed. Cheap, once the gallery's loader exists, and useful for the portfolio and for teaching pages.

## Releases (as PRs)

1. **Format first** (the brief's suggested first PR, slightly reordered so nothing depends on blocked hosts):
   - the manifest and its schema;
   - the `attribution` key in the project format;
   - validation tests (Vitest and pytest);
   - `python/samples/common.py`;
   - the canon folder with one worked example, drawn by hand (it exercises the format end to end without external data);
   - **ResPlan step 0 and ~10 samples**, if Greg approves the pickle handling;
   - a minimal gallery with attribution, including in exports.
2. **Practice and compare:** matching, the score line, `jgraph.match`, a shared fixture, browser tests.
3. **ResPlan to ~50 samples**, and gallery filters.
4. **Swiss Dwellings**, run on Greg's machine (or with Zenodo allowed).
5. **Metros** (Wikidata, and Natural Earth backgrounds), with coverage reports.
6. **Territories**, Spain first.
7. Later: whole-building Swiss samples on several floors; relational categories (no background, with auto-layout; the format already allows `background: []`).

Each PR keeps `npm test`, `npm run check`, `npm run test:e2e` and `pytest python` green, updates `docs/file-format.md` / the schemas, and adds the new data sources to the home page's credits.

## Questions for Greg

1. **ResPlan's pickle:** may the adapter load it (pinned by checksum, in an isolated environment), or should we look for a non-pickle copy first? This decides whether ResPlan can be in the first PR.
2. **Root:** OK to use the graph's `origins` (plus a text `rootHint` for background-only samples) instead of a separate `defaultRoot`?
3. **CSV attribution** as a `# Source: …` first line: OK, or would you rather keep CSVs clean?
4. **Network access** for Wikidata, Overpass, Natural Earth and Zenodo: run those adapters on your machine, or add the hosts to this environment so they can run here?
5. **Canon example:** which building, and is a redrawn diagram fine for it?
6. **Practice mode:** is placing spaces by position (with room outlines where available) the matching you'd expect students to be marked by, or should they also label spaces with the room names?
