# The sample library

Ready-made plans and maps to practise on, grouped by category. Some come with a graph, which you can start from to save time; others are background only. Either way, nothing is marked: the graph is one reading of the plan, not the answer.

## Files

```
public/samples/
  index.json                      the manifest (built; don't edit by hand)
  <category>/manifest*.part.json  one per adapter (manifest.<adapter>.part.json when several share a category)
  <category>/<id>.jgraph.json     the sample's project
  <category>/<id>.png             background image(s)
  <category>/<id>.thumb.png       thumbnail (sample panel preview, home page)
  <category>/PROVENANCE.md        inputs, checksums, coverage notes
```

Everything under `public/` is served as-is from the site, at `…/J-Graph/samples/`. Samples load only when chosen, so the library can grow without slowing the tool.

## Manifest (`index.json`)

Schema: [`samples.schema.json`](samples.schema.json).

```json
{
  "version": 1,
  "categories": [{ "id": "canon", "title": "Canon buildings", "kind": "spatial" }],
  "samples": [
    {
      "id": "casa-rio-frio",
      "category": "canon",
      "title": "Casa Río Frío",
      "source": { "name": "…", "url": "https://…" },
      "licence": "…",
      "attribution": "…",
      "project": "canon/casa-rio-frio.jgraph.json",
      "images": [{ "id": "sheet", "path": "canon/casa-rio-frio.png", "width": 766, "height": 487 }],
      "bounds": null,
      "projection": null,
      "thumbnail": "canon/casa-rio-frio.thumb.png",
      "stats": { "spaces": 21, "links": 26, "floors": 2 }
    }
  ]
}
```

| Key | Meaning |
|---|---|
| `id` | Unique, lowercase, `a-z0-9-`. |
| `category` | One of `categories[].id`. The sample panel shows only categories that have samples, so a new adapter needs no app change. Each category may set a `color` (`#rrggbb`), used to tag its chip and list rows, and a `featured` sample id, shown on the home page. A category's `kind` is `spatial` (a plan or map behind the graph) or `relational` (no background: `images` is empty, floors have `imageId: null`, positions are an automatic layout, and the panel offers no blank start). |
| `source`, `licence`, `attribution` | Where it came from, the SPDX-style licence id, and the line shown to people. **Required for every sample.** |
| `project` | A `.jgraph.json` project (see [file-format.md](file-format.md)) with no embedded images: its `images` list is empty, and its floors refer to this sample's `images` by `imageId`. A project with no spaces makes a background-only sample. |
| `images` | The background files, each with its pixel size. Several floors may use one image with different crops. |
| `bounds`, `projection` | For map samples: the area the background covers (degrees) and how it was projected (`EPSG:3857`, Web Mercator fitted to the bounds). Otherwise `null`. |
| `thumbnail` | A small PNG for the preview. |
| `stats` | Spaces, links and floors, shown in the list and preview. |
| `level`, `tags` | Optional filters. |
| `rootHint` | For background-only samples: a note on where a J-graph would start (e.g. "the entrance at the bottom"). Samples with a graph use the project's `origins` instead. |

## How the app loads a sample

1. Fetch the sample's project and images.
2. Put each image into the project as a `data:` URL (so the project is self-contained from then on, and saves with its images like any other).
3. Set the project's `attribution` from the manifest; it stays with the project through saves and appears under the plan and in every export.
4. **Start from the provided graph**, or **start blank**: the same floors and backgrounds with no spaces, links or scenarios.

## Coordinates

Spaces are positioned in **pixels of their floor's image**, like any project. Map adapters project longitude/latitude to pixels themselves (Web Mercator fitted to `bounds`), so the app needs no map code. `bounds` and `projection` are kept so that a later live import can line up with the same backgrounds.

## Adding a category

Write an adapter in `python/samples/` that writes `public/samples/<category>/` (its files and `manifest.part.json`), then run:

```bash
cd python
python -m samples build <category>   # writes public/samples/<category>/
python -m samples index              # merges every manifest.part.json into public/samples/index.json
```

Checks (`npm test` and `pytest python`, both in CI): the manifest validates; every project validates against `jgraph.schema.json` and opens in both the app and `jgraph.load()`; every file exists and every image has the stated size; every floor's `imageId` is in the sample's `images`; every space lies inside its floor's image (or, for exteriors, close to it); ids are unique and licences are on the allow-list.

Allowed licences: `CC-BY-4.0`, `CC0-1.0`, `ODbL-1.0`, `PDDL-1.0`, `MIT`, and `LicenseRef-…` ids for terms set out in the attribution (e.g. material used with permission).
