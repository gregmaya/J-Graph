# The `.jgraph.json` project file

A J-Graph project is a single JSON file. **File → Save project** writes it; **File → Open project…** (or the home page) reads it; the Python module reads it with `jgraph.load()`. Everything, including the plan images, is in the one file, so it can be emailed or archived as is.

The machine-readable version of this page is [`jgraph.schema.json`](jgraph.schema.json) (JSON Schema, draft 2020-12). The test suite checks the example, the test fixtures and what the app saves against it.

## Version

```json
{ "format": 1, ... }
```

`format` is always `1`. Everything added since the first release (scenarios, images, floors, node floors) was **added as optional keys**, so a format-1 reader that ignores keys it does not know still reads the active scenario's graph correctly. Readers should ignore unknown keys; writers should keep keys they do not understand when re-saving, if they can.

## Top level

| Key | Type | Meaning |
|---|---|---|
| `format` | `1` | File version. Required. |
| `name` | string | Project name. |
| `nodes` | [Node] | Spaces of the **active** scenario. Required. |
| `links` | [Link] | Links of the active scenario. Required. |
| `origins` | [string] | Node ids used as origins of the J-graph. Empty means "the exterior, if there is one". |
| `groups` | [Group] | Named, coloured sets of spaces. Shared by all scenarios. |
| `images` | [Image] | Plan images, each stored once. Shared by all scenarios. |
| `floors` | [Floor] | Floors, **bottom floor first**. Shared by all scenarios. |
| `settings` | Settings | View settings (colouring, visual-link layer, plan opacity). |
| `scenarios` | [Scenario] | Optional. All scenarios, the active one included. |
| `activeScenario` | string | Id of the scenario whose graph is at the top level. |
| `attribution` | Attribution | Optional. Source and licence of the plan, for projects started from the [sample library](samples.md). |
| `plan` | null \| LegacyPlan | Legacy. Always written as `null`; see *Older files* below. |

## Node (a space)

```json
{ "id": "n4", "label": "C", "x": 130, "y": 186, "group": "g4", "floor": "main" }
```

| Key | Type | Meaning |
|---|---|---|
| `id` | string | Unique within its scenario; used to match spaces across scenarios. Required. |
| `label` | string | Shown on the plan and J-graph. Defaults to the id. |
| `name` | string | Optional full name (a station, a municipality), shown on hover, in the inspector and the table, and in CSV exports. The label stays short enough to fit a node. |
| `x`, `y` | number | Position in **pixels of its floor's image, uncropped**. Cropping a floor never moves spaces. Spaces may lie outside the image (e.g. the exterior). |
| `group` | string \| null | A group id, or null. One group per space. |
| `exterior` | boolean | Marks the exterior. At most one per graph; drawn black; default origin. |
| `floor` | string | A floor id. Missing or unknown → the first floor. |

## Link

```json
{ "a": "B", "b": "R", "kind": "access" }
```

Undirected. `kind` is `"access"` (walkable; the only kind used by the measures) or `"visual"` (the experimental visual layer). Default `"access"`. No self-links; a pair appears at most once per kind. A link between spaces on different floors is a **stair or lift**: it is an ordinary access link, and the measures treat it like any other.

## Floor and Image

```json
"images": [{ "id": "sheet", "image": "data:image/png;base64,…", "width": 766, "height": 487 }],
"floors": [
  { "id": "main",  "name": "Main level",  "imageId": "sheet", "crop": { "x": 15,  "y": 28, "w": 340, "h": 435 } },
  { "id": "upper", "name": "Upper level", "imageId": "sheet", "crop": { "x": 358, "y": 0,  "w": 408, "h": 487 } }
]
```

- `image` is a `data:image/…` URL (PNG, JPEG or WebP). Other URLs are refused, and the image is never fetched from anywhere.
- Several floors can share one image with different crops (two levels drawn side by side on one sheet).
- `crop` is a rectangle in image pixels, or `null` for the whole image. It only changes what is shown.
- `imageId: null` means the floor has no plan (a blank canvas).

## Group

```json
{ "id": "g1", "name": "patios", "color": "#e07a1f" }
```

## Settings

| Key | Values | Default |
|---|---|---|
| `colourBy` | `"group"`, `"integration"`, `"depth"`, `"floor"`, `"none"` | `"group"` |
| `visualLayer` | boolean: show and count visual links | `false` |
| `countSelf` | boolean: each space counts itself as visible | `false` |
| `planOpacity` | 0–1 | `0.45` |
| `planVisible` | boolean | `true` |

## Attribution

```json
"attribution": {
  "text": "ResPlan (Agour et al.), CC BY 4.0",
  "licence": "CC-BY-4.0",
  "source": { "name": "ResPlan", "url": "https://github.com/m-agour/ResPlan" },
  "sample": "resplan-03141",
  "title": "Three-bedroom flat"
}
```

Set when a project starts from a library sample, and kept through saves, so a drawing made over someone else's plan stays credited. `text` (required) is shown under the plan and added to every export: a footer on SVG and PNG figures, and a first line `# Source: …` in CSV files (read them with `comment="#"` in pandas or R). `source.url` must be `http(s)`.

## Scenarios

```json
"scenarios": [
  { "id": "base", "name": "Base",        "nodes": […], "links": […], "origins": [] },
  { "id": "s2",   "name": "no exterior", "nodes": […], "links": […], "origins": ["A"] }
],
"activeScenario": "base"
```

Each scenario is a full graph (`nodes`, `links`, `origins`) on the shared floors, images and groups. The **top-level `nodes`, `links` and `origins` are the active scenario's**: J-Graph writes them in both places, and when they disagree the top level wins. A file without `scenarios` has one scenario, called "Base". Spaces are matched between scenarios by `id`.

## Rules the schema can't express

J-Graph checks these when opening a file, and refuses or repairs as noted:

- Node ids are unique within a graph (refused otherwise: `duplicate-node`).
- Every link's `a` and `b` are node ids of the same graph (refused otherwise: `dangling-link`).
- Self-links and duplicate links are dropped.
- Only the first node marked `exterior` keeps the mark.
- `group`, `floor` and `origins` that point nowhere are dropped (the space goes to no group, the first floor, and the origin is ignored).
- A floor's `imageId` that points to no image becomes `null`; images that are not `data:image/` URLs are dropped; a crop with a non-positive size becomes `null`.

## Older files

Files saved before floors existed have a single plan:

```json
"plan": { "image": "data:image/png;base64,…", "width": 766, "height": 487 }
```

On opening, this becomes one image (`img1`) and one floor (`f1`, "Floor 1") with no crop, and every space is put on it. The next save writes `images` and `floors` and sets `plan` to `null`. Files without `scenarios`, `images` or `floors` open as one scenario on one floor.

## Reading it in Python

```python
import jgraph

p = jgraph.load("house.jgraph.json")      # the active scenario
for s in jgraph.scenarios(p):              # or every scenario
    table = jgraph.measures(s)             # per-space measures, with "floor" and "group"
    print(s.name, jgraph.summary(s, table))
```
