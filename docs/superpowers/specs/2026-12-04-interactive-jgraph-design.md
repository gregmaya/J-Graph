# Interactive J-Graph tool: design brief

Date: 2026-12-04 · Owner: Greg Maya · Repo: `gregmaya/J-Graph`

## 1. Intent

A small, free, browser-based tool for drawing a building's access graph on top of its plan and reading the basic Space Syntax measures from it. You load a plan image, place a node in each space, link the spaces you can walk between, pick one or more origins, and the justified graph (J-graph) and measures appear straight away.

It grows out of two earlier pieces of Greg's work:

- The J-graph notebooks: `Creating_J_graph_tool.ipynb` in this repo (2022, single origin) and `personal_web/work/data_viz/jgraph.ipynb` (2024, `jgraph_from_multiple_origins`), built around Rogelio Salmona's Casa Río Frío. The method was first used in on-site workshops during Greg's 2019 Salmona residency.
- A hand-drawn "topological intervisibility" study of Tate Modern, which laid visual relations as dotted lines over access J-graphs.

### Audience, in order

1. **Students learning Space Syntax**, including Greg's OsloMet students. The tool has to teach as well as compute: concepts explained where they appear, with references to the original literature.
2. **Architects** checking their own plans. They want to drop in a plan, get the numbers fast and export a figure. The teaching layer must never slow them down.
3. **Greg's portfolio** (bonus). Linked from https://gregmaya.github.io/portfolio/ in v1, opening the Casa Río Frío example. A cut-down embed mode is in the pipeline.
4. **Technical readers** who want to see and reuse the method in Python (see §6).

### Success

- A student with no setup can open a link in a lecture, rebuild Casa Río Frío or their own plan in about 15 minutes, and explain what changed when they moved the origin.
- The numbers match an independent NetworkX calculation on the same graph.
- An architect can export a clean J-graph figure for a presentation.

## 2. Goals, non-goals, anti-goals

**Goals (v1)**
- Draw an access graph over one plan image: add, move, rename and delete nodes; link and unlink them.
- Single or multiple origins; the J-graph redraws live.
- Core measures (§4.2): depth from origins, mean depth, relative asymmetry (RA), real relative asymmetry (RRA), integration, and space type (A–D).
- Groups: named, coloured sets of spaces, used for colouring and for summary tables.
- Explanations in popups that open on click, each citing its source, plus a references panel.
- Save and reopen a project as one file; export figures and data.
- An experimental, opt-in layer of visual links (§4.4).
- A companion Python module and notebook that reproduce every measure (§6).

**Non-goals for v1** (all in the pipeline, §9)
- Multiple floors.
- Control and choice.
- Automatic detection of spaces from the image.
- Accounts, a server, or cloud storage.
- Editing graphs on a phone. Phones can view and explore a loaded project; building a graph is a desktop task.

**Anti-goals** (would make it a failure even if it works)
- A teaching layer that gets in the way: tours, modals on load, or text over the drawing.
- Numbers that can't be traced: every measure must have its formula on the Methods page and match the Python reference.
- Plans leaving the user's machine. Architects will load unpublished work.
- Presenting multiple origins as the standard J-graph. It is an extension and must say so.

## 3. Constraints

- Static site only, served from GitHub Pages under `gregmaya.github.io/J-Graph/` (exact path is the builder's call). No backend.
- All processing stays in the browser; the plan image is never uploaded anywhere.
- Must work in current Chrome, Firefox and Safari on desktop. Viewing must work at 390 px wide.
- Interface in English for v1. Text lives in one file so a Spanish version can follow (Greg's sites are bilingual).
- Licence stays MIT (current repo licence).
- Graph sizes to plan for: up to ~250 spaces (Tate Modern had 225 convex spaces). Layout and measures must stay interactive at that size.
- Reference images of the Tate Modern study came from client work and are **not** to be committed. They are described in §4.4 instead.

## 4. What the tool does

### 4.1 Building the graph

- **Plan:** load one image (PNG, JPEG or WebP). It sits under the drawing at reduced opacity, which the user can adjust, and can be hidden. A blank canvas works too (no plan).
- **Spaces (nodes):** click to place. Each has a label (auto A1, A2… editable; Greg's examples use letters), a position on the plan, and optional groups. Drag to move, delete with a key or button.
- **Exterior:** one node can be marked as the exterior (in Casa Río Frío it is `X`). It takes part in the graph like any space and is drawn differently (solid black, as in the Tate drawings). It is the default origin when present.
- **Access links:** drag from one node to another, or select two nodes and press a key. Undirected, no duplicates, no self-links.
- **Undo and redo** for every edit.
- **Groups:** create named groups with a colour; assign spaces to one group in v1 (multiple groups is the builder's call if cheap). Nodes take their group colour in both the plan and the J-graph. The Tate study used two dimensions (building × exhibition/non-exhibition), shown by hue and lightness. v1 supports one grouping; a second grouping axis is in the pipeline.

### 4.2 Analysis (the core, always on)

Computed on the access graph only. Let k be the number of nodes in the connected graph, d(i,j) the number of steps between two spaces.

| Measure | Definition |
|---|---|
| Depth from origins | For each space, d to the nearest origin (multi-source breadth-first search). |
| Total depth TDᵢ | Σⱼ d(i,j) |
| Mean depth MDᵢ | TDᵢ / (k − 1) |
| Relative asymmetry RAᵢ | 2(MDᵢ − 1) / (k − 2) |
| Real relative asymmetry RRAᵢ | RAᵢ / Dₖ, with Dₖ = 2{k[log₂((k + 2)/3) − 1] + 1} / [(k − 1)(k − 2)] |
| Integration | 1 / RRAᵢ (higher = more integrated) |
| Space type | By pruning (decided by Greg): remove dead ends repeatedly. Removed spaces are A (one link) or B (more than one link). Of the remaining spaces, those with exactly two links among the remaining are C, those with more are D. Exception: a space on a chain joining two rings sits on no ring and is B. |

Notes for the builder:
- **Mean depth divisor:** the 2024 notebook averages over all k nodes including the space itself (divides by k). The standard definition divides by k − 1. Use k − 1, and say so in the Methods page. Fix the Python module to match.
- **Space types:** use the pruning rule in the table, not a literal count of rings. Counted literally, every remaining space in Casa Río Frío lies on 15+ rings and no space would be C. The chain exception: after pruning, a space whose links in the remainder are all bridges (removing any one disconnects the remainder) is B. Test it explicitly. Expected for Casa Río Frío: C = A, G, I, J, R. Popups and the Methods page describe the rule as pruning and cite Hillier (1996).
- **Disconnected graphs:** measures are only defined on a connected graph. If the graph has more than one component, show a clear notice, compute measures per component, and grey out spaces that can't be reached from the origins in the J-graph.
- Small graphs: RA needs k > 2 and RRA a defined Dₖ; show "n/a" below that.
- **Exterior in the numbers** (call made): the exterior is part of the graph, so it counts in k and in every space's TD, MD, RA, RRA and integration. It is left out of the graph-wide and group summaries (number of spaces, means, type counts) and of the visual-link summary, and has its own row in the per-space table. The Methods page states this.

**Outputs**
- A per-space table (label, group, depth from origins, TD, MD, RA, RRA, integration, type), sortable, exportable to CSV.
- Graph-wide summary: number of spaces and links, maximum depth from origins, mean of MD, mean integration, count of each space type. When groups exist, the same summary per group.
- Clicking a row highlights the space in the plan and the J-graph, and the other way round.

### 4.3 The J-graph view

- Spaces arranged in horizontal rows by depth from the origins, with origins at the bottom (the convention in Greg's drawings: exterior at the bottom, depth going up).
- Space-type letter shown beside each node, as in the Tate drawings.
- Nodes coloured by group, or by a chosen measure (integration or depth) on a sequential scale with a legend. The current notebook uses viridis; the builder may pick any accessible sequential scale.
- **Origins:** click spaces to add or remove them as origins. A single origin gives the classic J-graph. Several origins give depth to the nearest origin; the panel says plainly that this extends the classic method (see §5).
- **Layout:** keep edge crossings low within reason. Order nodes in each row to reduce crossings (for example the barycentre method, a few sweeps). Exact algorithm is the builder's call; it must handle ~250 nodes without stalling.
- Plan view and J-graph sit side by side on desktop; on narrow screens they become tabs.

### 4.4 Visual links (experimental, off by default)

Labelled "Experimental" in the interface. Based on Greg's Tate Modern study of topological intervisibility.

- **Visual link:** a second link type between two spaces that see each other but aren't directly walkable. Drawn as a dotted curve in both the plan and the J-graph. The user draws them in a separate mode.
- **They never change the access analysis:** depth, MD, RA, RRA, integration and space type are computed on access links only. Turning the layer on or off never moves a node; it only draws over the existing layout.
- **Visibility count** per space: the number of spaces it can see. By default every access neighbour counts as visible, so the count is (access links) + (visual links to spaces not already access neighbours).
- **Count itself:** a setting, off by default. When on, each space adds 1 for itself, and the node gets a dotted halo (the B3 vs B4 distinction in Greg's drawings). Default off because whether a space "sees itself" is debatable; the Methods page explains the choice.
- **Notation:** when the layer is on, labels read as type letter plus visibility count, e.g. `B3`, `B4`. The letter refers to accessibility, the number to visibility.
- **Views outside** (call made): a space has a view outside if it has a visual link or an access link to the exterior node, since walkable implies visible. The summary counts spaces with at least one.
- **"All visual relations" view:** a small panel showing only the dotted network in the J-graph layout, so the density of visibility compared with access is visible at a glance.
- **Summary table**, as in the Tate study, overall and per group: number of spaces, number of visual relations, average per space, spaces with a view outside, share of spaces with a view outside.

### 4.5 Explanations and references

- A small "?" beside each concept: justified graph, depth, multiple origins, mean depth, RA/RRA/integration, space types, visual links, count itself. Click to open a short popup: two or three plain sentences and a citation. Nothing opens on load.
- A **Methods** page with every formula above, the algorithm choices (mean depth divisor, space-type pruning, multi-source search), and a link to the companion notebook.
- A **References** panel. Starting list, every entry to be checked against the original before it ships (Greg to confirm the list):
  - Hillier, B. and Hanson, J. (1984) *The Social Logic of Space*. Cambridge University Press. (Justified graph, RA, RRA, Dₖ.)
  - Hillier, B., Hanson, J. and Graham, H. (1987) "Ideas are in things: an application of the space syntax method to discovering house genotypes". *Environment and Planning B* 14(4). (J-graphs of buildings.)
  - Hillier, B. (1996) *Space is the Machine*. Cambridge University Press. (A–D space types.)
  - Bafna, S. (2003) "Space syntax: a brief introduction to its logic and analytical techniques". *Environment and Behavior* 35(1). (Student primer.)

### 4.6 Saving, sharing, export

- **Project file:** one `.jgraph.json` containing the plan image (as embedded data), nodes, links (access and visual), groups, origins and settings. Save downloads it; open loads it. Versioned with a `"format": 1` field.
- **Local autosave** in the browser so a refresh doesn't lose work.
- **Exports:** J-graph and plan as SVG and PNG; per-space table as CSV; graph as nodes CSV + edges CSV; the JSON above for the Python module.
- **Example:** Casa Río Frío ships as a built-in example, loadable in one click. Greg supplies a plan image with space labels; until then, the example loads without a plan. Its graph is 21 spaces and 26 links, the 2024 notebook's list with the repeated C–D removed (confirmed by Greg as complete):
  `M–L, L–K, K–Q, O–Q, Q–P, N–Q, Q–C, C–E, T–R, S–R, J–B, J–F, B–R, B–C, B–A, R–D, C–D, C–F, G–H, G–F, F–I, A–X, D–H, D–X, H–X, I–X`. X is the exterior.

## 5. Approaches considered

1. **Browser app in TypeScript, static (chosen).** SVG drawing, Svelte for the interface, graph maths in a separate pure module with tests. No server, private by design, opens from a link, embeddable in the portfolio. Cost: the analysis is reimplemented outside NetworkX, mitigated by the Python reference and cross-check tests.
2. **Python app (Streamlit or marimo).** Keeps NetworkX, but drawing on a plan needs a custom JavaScript widget anyway; Streamlit needs a server that sleeps; neither embeds cleanly in a static portfolio. Rejected because it fights the core interaction.
3. **Python library only.** Good for coders, but drops "anyone can use it" and drawing on a plan. Kept as the technical companion (§6), not the product.

Greg chose 1 with a technical companion.

## 6. Technical companion (Python)

For the technical audience, in the same repo:

- `python/jgraph/`: a small module (NetworkX-based) that loads the tool's `.jgraph.json`, computes every measure in §4.2 and the visibility counts in §4.4, and draws a J-graph with Matplotlib. It replaces the functions in the old notebooks and fixes the mean depth divisor.
- `notebooks/jgraph_walkthrough.ipynb`: the Casa Río Frío walkthrough, rewritten from the 2024 notebook, runnable in Colab, loading an exported project file. Linked from the tool's Methods page.
- Published to PyPI later if there is demand; v1 is install-from-repo.
- The existing `Creating_J_graph_tool.ipynb` moves to `notebooks/archive/` with a note.

**Cross-check:** a shared set of test graphs (Casa Río Frío, a pure tree, a single ring, two rings joined by a chain, a disconnected pair) stored as JSON fixtures with expected values. Both the TypeScript tests and the Python tests run against them in CI.

## 7. Decided (by Greg)

- Audience: students first, architects second, portfolio as a bonus.
- Popups with explanations, plus references to the original Space Syntax literature.
- v1 analysis = depth plus core building measures (MD, RA, RRA, integration, A–D types). Control and choice later.
- Space types by the pruning rule.
- Casa Río Frío: 26 links, no repeats.
- Visual links as an experimental, on/off layer, following the Tate Modern intervisibility study. Notation: letter = accessibility type, number = number of visible connections. Counting the space itself is debatable, so it's a setting.
- Groups are part of the main tool.
- One plan per project in v1; multiple floors next.
- Browser app in TypeScript (approach 1), with a small Python library and notebook for technical readers.

## 8. Calls made in this brief (Greg to check)

- Svelte for the interface; SVG for drawing; Vite build; GitHub Pages deploy via Actions.
- Exterior handled as a special node rather than a per-space "sees outside" tag; a view outside is a visual link to it.
- Origins at the bottom of the J-graph, depth upward.
- "Count itself" off by default.
- Mean depth divides by k − 1 (differs from the 2024 notebook).
- One group per space in v1.
- English only in v1, with all text in one file for a later Spanish version.
- Tate images stay out of the repo.
- Exterior counts in each space's measures but not in summaries.
- A door to the exterior counts as a view outside.
- Portfolio links to the tool in v1; embedding comes later.

## 9. Pipeline (after v1)

1. Multiple floors: one plan per floor, a floor switcher in the editor, stair/lift links across floors. Analysis stays one graph.
2. Control and choice.
3. A second grouping axis (e.g. building × use), as in the Tate study.
4. Share by link (graph encoded in the URL, without the plan image).
5. Spanish interface.
6. `jgraph` on PyPI.
7. Embed mode for the portfolio: view-only, fits a column, opens a given example.
8. Comparing two origin sets, or access with and without visual links, side by side.

## 10. Left to the builder

- Project structure, state management, and the exact layout algorithm, within §4.3.
- Keyboard shortcuts and editor details, as long as every action also has a visible control.
- Visual design, within: white background, restrained colour, no template look. Greg's own drawings (thin black lines, monospace labels, an accent orange for headings) are a good starting point.
- Test framework choice; tests are required for the graph module and the cross-check fixtures.
