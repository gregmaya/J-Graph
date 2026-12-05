# Sample library: implementation plan

Date: 2026-12-05 · Brief: `J-Graph-samples-brief.md` (Greg, 5 Dec 2026) · Status: **PR 1 (format) built; the rest planned**

## Goal

A library of ready-made samples, grouped by category, so people can practise access graphs and J-graphs without finding their own plans. Some samples come with a graph; some are background only. This release covers spatial categories; the format leaves room for relational ones (no background).

**A provided graph is a shortcut, not an answer.** Greg: there's no right or wrong reading of a plan; interpretation and experimentation are the point. So there is no marking, matching or scoring. Loading a sample offers **Start from the graph** (to save time) or **Start blank** (the same plans, nothing drawn).

## Decisions

Settled with Greg (5 Dec):

- **Root:** the project's own `origins` (empty = the exterior); no separate `defaultRoot`. Background-only samples can carry a text `rootHint`.
- **CSV attribution:** a first line `# Source: …`.
- **Casa Río Frío** stays the main example, and is also the first sample in the library ("Canon buildings"), built from the main example so the two can't drift.
- **Practice mode** = start blank, or start from the provided graph. No comparison against the provided graph, no marking.
- **Start with the format PR.**

My calls, made while building PR 1:

1. **A sample's graph is a `.jgraph.json` project.** Same schema and parser; no parallel format. Its `images` list is empty, and its floors refer to images listed in the manifest by `imageId`, which also covers crops and shared images (Casa Río Frío is two floors cropped from one sheet). A project with no spaces is a draw-it-yourself sample, so every sample has a project.
2. **Adapters write pixel coordinates** (for maps: Web Mercator fitted to the sample's `bounds`); the manifest keeps `bounds` and `projection` for a later live import.
3. **Attribution travels with the project**: an optional `attribution` key in the project format (still `format: 1`), kept through saves, shown under the plan and added to every export.
4. **Lazy loading**: the manifest is small; a sample's files are fetched only when chosen.

Details: [`docs/samples.md`](../../samples.md), [`docs/samples.schema.json`](../../samples.schema.json), [`docs/file-format.md`](../../file-format.md).

## Still open (for Greg)

1. ~~Licence for the Casa Río Frío plans~~ — settled: credited to the Fundación Rogelio Salmona (`LicenseRef-fundacion-rogelio-salmona`), in the sample, the main example and the home page.
2. **ResPlan's data file is a Python "pickle".** Opening a pickle can run any code its author put in it, so it's like running a program downloaded from the internet, and this environment's safety check stopped me from opening it. When we get to ResPlan, Greg chooses:
   - (a) let it be opened here, in a throwaway folder, only the exact file we checked (its SHA-256 starts `f718de88…`);
   - (b) run the conversion on his own computer;
   - (c) find a copy of the data that isn't a pickle.
3. **Network access, for later PRs.** The environment that builds the samples can reach GitHub, but not Zenodo (Swiss Dwellings), Wikidata, Overpass or Natural Earth (metros and territories). This only affects where those conversion scripts run, never the live tool or its visitors. When we get there: either allow those sites for this environment (a one-time setting), or Greg runs the scripts on his computer.

## Releases

### PR 1: format, first sample, gallery (done)

- `docs/samples.schema.json` and `docs/samples.md`; `public/samples/index.json`, built from per-category `manifest.part.json` files, so a new category needs no app change.
- `attribution` in the project format (schema, parser, Python `Project.attribution`).
- `python/samples/`: `common.py` (writer, manifest merge, thumbnails, library check), `canon.py` (Casa Río Frío), and a CLI: `python -m samples build|index|check`.
- App:
  - a `#/samples` gallery, reached from the home page and **File → Load a sample…**, with category chips and cards (thumbnail, stats, attribution, "graph included" / "draw it yourself");
  - **Start from the graph** / **Start blank**;
  - an attribution line under the plan (and under the comparison plan);
  - attribution in SVG/PNG footers and SVG metadata, and as a `# Source:` line in CSVs.
- Tests:
  - Vitest and pytest validate the manifest and every sample: schema, files, image sizes, image ids, spaces inside their image, loading as the app does, and agreement with the main example;
  - pytest checks that the library check catches broken samples;
  - a Playwright test covers gallery → start from graph → exports → start blank → new project.

### Samples as a panel in the tool (done)

Greg (5 Dec): with 57 samples in four categories, a page of cards felt like a repository of samples rather than part of the tool. Now:
- **File → Load a sample…** opens a panel over the plan: search, colour-tagged category chips, a level filter, a compact list grouped by category (title, spaces, level), and a preview (thumbnail, description, stats, attribution, **Start from the graph** / **Start blank**). Double-click a row to start from its graph. Esc closes it.
- The home page shows three picks across scales (a flat, Casa Río Frío, Spain's communities) and **Browse all samples…**.
- `#/app/sample/<id>` opens a sample directly; the old `#/samples` address opens the panel.

### PR 2: Everyday dwellings from ResPlan (~10 done; ~50 next)

**Done (10 samples).** As built:
- The pickle was scanned without unpickling: it only refers to `shapely.io.from_wkb` and two numpy number types. It's opened with an unpickler that allows exactly those; a test proves it refuses anything else.
- All inputs are pinned by SHA-256, and `resplan_utils.py` was read before use.
- Survey of 400 plans: all have a front door, 7 needed a fallback link, sizes run 6–18 spaces (median 9), and 78% are trees.
- **Balcony rule** (refined after looking at the drawings): a balcony with no door is reached through *one* window (from the living room, else the kitchen, else a bedroom); every other window stays a visual link. Treating all balcony windows as doors had linked bathrooms to balconies.
- **No floor areas in titles:** ResPlan's `area` field may include more than the flat.
- **Licence note:** the repository's `LICENSE` says CC BY 4.0 for the data we use, but its `croissant.json` describes the Kaggle release as CC BY-NC-SA 4.0. Both are recorded in `public/samples/dwellings/PROVENANCE.md`.
- To rebuild: `RESPLAN_DIR=<folder with the pinned files> RESPLAN_N=10 python -m samples build dwellings`.

The original plan for this PR:

- **Source:** ResPlan, https://github.com/m-agour/ResPlan (CC BY 4.0 data, MIT code; derived from public real-estate listings; plans can be withdrawn through their `TAKEDOWN.md` / `REMOVED.md`, which the adapter honours).
- **Step 0** (after open question 2): survey the pinned file for the share of plans with a front door, needing `fallback` links, with window links, and the spread of sizes; this sets the curation thresholds.
- **Graph:** use ResPlan's strict `plan_to_graph` only.
  - **Access links** are `via_door`, `via_opening` (a wall-free shared boundary) and `direct` (front door ↔ room).
  - **Visual links** (the experimental layer) come from `via_window`.
  - **Dropped:** `adjacency` (it also links rooms that only share a wall, so never call `add_adjacency_edges`) and `fallback` (artificial; such plans are skipped).
  - **Exterior:** a node just outside the plan, beyond the front door.
  - **Positions:** each room's `representative_point()`, which stays inside L-shaped rooms.
  - **Labels:** short (`Liv`, `Kit`, `Bed1`, `Bath1`, `Hall`, `Bal`…), with the room type as a group so "colour by group" works at once.
- **Curation:** deterministic, not random.
  - Exclude augmented plans, removed plans, plans with no front door, and plans with disconnected access.
  - Stratify by rooms × rings, and pick by a fixed rule.
  - Ids are listed in `python/samples/resplan_ids.txt` for review.
- **Render:** our own drawing style. Tests use tiny hand-made plan shapes, so CI never needs the pickle.

### ~~PR 3: Swiss Dwellings~~ (dropped for now)

Greg (5 Dec): with 50 ResPlan flats, another set of dwellings adds little. Strive for **diversity of categories** instead. Swiss Dwellings stays possible later, e.g. for whole multi-floor buildings.

### Transport (investigation, 5 Dec; not started)

Greg asked for a new category, **transport**. A network has two J-graph readings, and both teach something:

- **Stops as spaces**, links between consecutive stops: depth = stops from the root.
- **Lines as spaces**, links where lines interchange: depth = number of changes. This is the topological reading space syntax uses for streets (axial lines), so it fits the tool best.

Candidates, by what they teach and where the data comes from:

| Sample | Spaces | Source | Reachable now? |
|---|---|---|---|
| Metros (Madrid, London, Paris, Mexico City): stations and lines | 30–300 | Wikidata (CC0): stations, lines (P81), adjacency (P197) | No: needs `query.wikidata.org` |
| Denmark with bridges and ferries, as **scenarios** on the municipality map: land only / + bridges / + ferries | 98 | the existing map plus a short hand list of bridges and ferry routes (our own reading, cited) | Yes |
| Airline networks: airports as spaces, direct routes as links (hubs show as shallow, integrated cores) | 50–200 per region | OpenFlights (ODbL, routes frozen in 2014) | Yes (GitHub) |
| Bus or tram networks | 100s | city GTFS feeds (e.g. Madrid CRTM, CC BY) | No: each city's portal |

Recommendation: start with **Denmark's bridges and ferries as scenarios** (no new data source, and it shows comparison at work: Funen and Jutland join the Zealand graph once the Great Belt and Little Belt bridges count), then **metros, lines-as-spaces first**, once `query.wikidata.org` is allowed. Airline networks are possible, but the routes are 2014's.

### Transport networks: metros (built 5 Dec)

Greg (5 Dec): allow Wikidata; no Denmark bridges. Built by `python/samples/metros.py`:
- **Five networks**: Glasgow (beginner: a 15-station ring), Mexico City (165 stations), Madrid (242), London (272) and Paris (332). Madrid was merged first, the others once their snapshots were in. Stations are spaces; depth = stops from a central station. (A lines-as-spaces reading, depth = changes, was built and dropped: Greg didn't like it.)
- **Lines listed by hand** per network (Wikidata ids), so national rail sharing London's stations, Madrid's light rail and Paris lines 15–18 (not open) stay out. Links are Wikidata's *adjacent station* along a listed line.
- **Closed stations** (a closure date) are skipped, except a short hand list of stations that are open but whose old platforms closed (Charles de Gaulle–Étoile, Gare de Lyon, Charing Cross). Stations with a future opening date are skipped. Each build lists what it skipped in `PROVENANCE.metros.md`.
- **Snapshots**: Wikidata's query service was rate-limiting this environment (one request a minute, then refusals), so each city is read through the entity API instead: a walk from the root station along *adjacent station* links, following only stations on a listed line. Statements with an end time are ignored. Each snapshot is saved and pinned by SHA-256 (`python -m samples fetch metros` takes a new one); only pinned cities are built. Madrid needed one more hand fix: Chamartín carries a closure date from its 1998 rebuild.
- Station names are long, so labels are short codes and the full name goes in the new optional node `name` (hover, inspector, table, CSV).
- Graphs over 50 spaces now carry a notice that the drawing gets crowded while the measures stay exact, and the plan draws their spaces as small dots, labelled on hover or selection, so the background shows. The metro backgrounds draw the lines thick, in their colours.

The original plan:

### Relational networks (built 5 Dec)

Greg (5 Dec): try non-spatial networks before tagging a stable version, and show one example per category on the home page. Built by `python/samples/relational.py` from NetworkX's datasets:
- **Florentine families** (Padgett and Ansell 1993): 15 families, marriages; beginner. Two scenarios: from the Medici and from the Strozzi.
- **Zachary's karate club** (1977): 34 members; the two factions as groups; scenarios from the instructor and from the officer.
- **Les Misérables** (Knuth 1993): 77 characters, co-appearance; root Valjean.

No background: positions are a seeded spring layout, the floor is called "Diagram" and has no image, and the panel offers only "Start from the graph" (a blank start would leave nothing to draw over). Every category now names a `featured` sample, and the home page shows one card per category.

### PR 4: Metro systems (Madrid, London, Paris, Mexico City; open question 3)

- **Data:** Wikidata (CC0) for stations, lines (P81) and adjacency (P197); OSM only where coordinates are missing, which makes the sample ODbL.
- **Coverage:** a report per city of missing coordinates, missing adjacency and one-way links. Gaps are logged, and stations are never dropped silently.
- **Two samples per city:**
  - stations as spaces, adjacencies as links;
  - lines as spaces, interchanges as links (depth = number of changes), placed at the mean position of each line's stations.
- **Backgrounds:** our own render from Natural Earth (OSM water where needed), Web Mercator fitted to the network. London's station graph is ~270 spaces; if it's too dense, ship the Underground alone and say so.

### PR 5: Territories (done: 3 samples)

Built from Natural Earth on GitHub (public domain), regions as spaces and shared land borders as links:
- Spain's 15 mainland autonomous communities (intermediate, root Madrid);
- its 47 mainland provinces, coloured by community (advanced, root Madrid);
- Europe's 43 countries with a land border (advanced, root Germany). The UK and Ireland form a separate part.

Microstates count when they share a border; islands with no land border are listed in `PROVENANCE.md`.

**Islands (Greg, 5 Dec):** in every territory, land borders are access links, and each part cut off by water is joined to the nearest land by a visual link (a sea crossing): repeatedly the closest pair of regions in different parts, on real positions, until the map is one piece. Measures count land only; the visual layer shows the crossings. The Canaries and San Andrés are drawn in insets.

Added on Greg's request:
- **Colombia's departments** (Natural Earth; root Bogotá, which gets its own code, DC).
- **Madrid's 21 districts and 131 barrios**, from the Ayuntamiento de Madrid's open data (CC BY 4.0). These are TopoJSON, so adjacency is exact (a shared border arc), and the barrios are rooted at Sol. The environment "J-Graph" (personal, for this repository) allows `datos.madrid.es` and `geoportal.madrid.es` for these downloads.

- **Denmark's 98 municipalities**, coloured by region, root Copenhagen. Overpass (OpenStreetMap) could not be reached from the build environment, so, with Greg's agreement, the boundaries come from geoBoundaries (public domain, from Wikimedia Commons). Its borders are simplified and leave small gaps on land (Struer–Thisted, ~250 m), so the tolerance is 0.005°; real straits (the Little Belt, Fanø, Mors) stay unlinked. Ten sea crossings join Funen, Lolland-Falster, Bornholm and the small islands.

Original plan:

Planned graph: **regions as spaces, shared land borders as links** (Spain's provinces, with Madrid as the root; Europe's countries), which works without OSM. Rail links from OSM can come later as a second variant.

Original note:

Natural Earth cities and outline (public domain). Rail links from OSM where practical (ODbL); otherwise a background-only sample with city nodes.

### Later

- More canon buildings: our own redrawn diagrams, with a provided graph.
- Embedding any sample: `#/embed/sample/<id>`.
- Relational categories with no background (the format already allows it), with an auto-layout.

Each PR keeps `npm test`, `npm run check`, `npm run test:e2e` and `pytest python` green, updates the docs and schemas, and adds new data sources to the home page's credits.
