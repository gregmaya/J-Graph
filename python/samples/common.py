"""Shared helpers for sample adapters: writing samples, the manifest, and checks."""
from __future__ import annotations

import json
import struct
from pathlib import Path
from typing import Iterable, Optional

REPO = Path(__file__).resolve().parents[2]
SAMPLES = REPO / "public" / "samples"
PROJECT_SCHEMA = REPO / "docs" / "jgraph.schema.json"
MANIFEST_SCHEMA = REPO / "docs" / "samples.schema.json"

ALLOWED_LICENCES = {"CC-BY-4.0", "CC0-1.0", "ODbL-1.0", "PDDL-1.0", "MIT"}

CATEGORIES = {
    # colours: distinct from the tool's orange accent and readable as text on white
    # featured: the sample the home page shows for the category
    "canon": {"id": "canon", "title": "Canon buildings", "kind": "spatial", "color": "#a5486e", "featured": "casa-rio-frio",
              "description": "Well-known buildings, redrawn as diagrams, with a graph to start from."},
    "dwellings": {"id": "dwellings", "title": "Everyday dwellings", "kind": "spatial", "color": "#2f6aa3",
                  "featured": "resplan-06390",
                  "description": "Ordinary flats, with the rooms and doors read from the plan."},
    "transport": {"id": "transport", "title": "Transport networks", "kind": "spatial", "color": "#3c8a4e",
                  "featured": "metro-madrid-stations",
                  "description": "Metro networks: stations as spaces (depth = stops), or lines as spaces (depth = changes)."},
    "territories": {"id": "territories", "title": "Territories", "kind": "spatial", "color": "#8a6d3b",
                    "featured": "spain-communities",
                    "description": "Regions as spaces, shared land borders as links; sea crossings as visual links."},
    "relational": {"id": "relational", "title": "Relational networks", "kind": "relational", "color": "#6b5aa5",
                   "featured": "florentine-families",
                   "description": "Graphs with no plan behind them (families, friends, characters), laid out automatically."},
}


def licence_ok(licence: str) -> bool:
    return licence in ALLOWED_LICENCES or licence.startswith("LicenseRef-")


def image_size(path: Path) -> tuple[int, int]:
    """Width and height of a PNG (read from its header; no imaging library needed)."""
    with open(path, "rb") as f:
        head = f.read(24)
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"{path} is not a PNG")
    return struct.unpack(">II", head[16:24])


def stats(project: dict) -> dict:
    return {
        "spaces": len(project["nodes"]),
        "links": sum(1 for l in project["links"] if l.get("kind", "access") == "access"),
        "floors": max(1, len(project.get("floors") or [])),
    }


def write_sample(category: str, record: dict, project: dict) -> dict:
    """Write a sample's project (images stripped) and return its manifest record, with stats."""
    out = SAMPLES / category
    out.mkdir(parents=True, exist_ok=True)
    project = dict(project)
    project["images"] = []  # images live beside the project; floors refer to them by id
    project["plan"] = None
    project.pop("attribution", None)  # set by the app from the manifest when loaded
    path = out / f"{record['id']}.jgraph.json"
    path.write_text(json.dumps(project, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    rec = {**record, "category": category, "project": f"{category}/{path.name}", "stats": stats(project)}
    rec.setdefault("bounds", None)
    rec.setdefault("projection", None)
    return rec


def write_part(category: str, records: Iterable[dict], adapter: Optional[str] = None) -> Path:
    """Write one adapter's manifest part; several adapters may share a category."""
    out = SAMPLES / category / (f"manifest.{adapter}.part.json" if adapter else "manifest.part.json")
    out.write_text(json.dumps({"category": CATEGORIES[category], "samples": list(records)}, indent=2,
                              ensure_ascii=False) + "\n", encoding="utf-8")
    return out


def build_index() -> Path:
    """Merge every category's manifest.part.json into index.json (sorted, deterministic)."""
    cats, samples = [], []
    for part in sorted(SAMPLES.glob("*/manifest*.part.json")):
        d = json.loads(part.read_text(encoding="utf-8"))
        if d["category"]["id"] not in {c["id"] for c in cats}:
            # the category's details come from CATEGORIES when it is listed there (one place to edit)
            cats.append(CATEGORIES.get(d["category"]["id"], d["category"]))
        samples.extend(d["samples"])
    order = list(CATEGORIES)
    cats.sort(key=lambda c: order.index(c["id"]) if c["id"] in order else len(order))
    levels = ["beginner", "intermediate", "advanced"]
    # within a category: easiest first, then smaller first, so the gallery reads as a progression
    samples.sort(key=lambda s: (order.index(s["category"]) if s["category"] in order else len(order),
                                levels.index(s["level"]) if s.get("level") in levels else len(levels),
                                s["stats"]["spaces"], s["id"]))
    out = SAMPLES / "index.json"
    out.write_text(json.dumps({"version": 1, "categories": cats, "samples": samples}, indent=2,
                              ensure_ascii=False) + "\n", encoding="utf-8")
    return out


def make_thumbnail(image: Path, project: dict, out: Path, width: int = 320) -> None:
    """A small PNG: the background, with the graph drawn lightly over it (needs Pillow)."""
    from PIL import Image, ImageDraw

    if image is None:  # a relational sample: no background, just the graph
        im = Image.new("RGB", (int(max(n["x"] for n in project["nodes"]) + 40),
                               int(max(n["y"] for n in project["nodes"]) + 40)), "white")
    else:
        im = Image.open(image).convert("RGB")
    W, H = im.size
    # include spaces lying off the image (e.g. the exterior)
    xs = [n["x"] for n in project["nodes"]] + [0, W]
    ys = [n["y"] for n in project["nodes"]] + [0, H]
    x0, y0 = min(xs) - 12, min(ys) - 12
    canvas = Image.new("RGB", (int(max(xs) + 12 - x0), int(max(ys) + 12 - y0)), "white")
    faded = Image.blend(Image.new("RGB", im.size, "white"), im, 0.55)
    canvas.paste(faded, (int(-x0), int(-y0)))
    d = ImageDraw.Draw(canvas)
    pos = {n["id"]: (n["x"] - x0, n["y"] - y0) for n in project["nodes"]}
    floors = {n["id"]: n.get("floor") for n in project["nodes"]}
    for l in project["links"]:
        if l.get("kind", "access") == "access" and floors[l["a"]] == floors[l["b"]]:
            d.line([pos[l["a"]], pos[l["b"]]], fill=(40, 40, 40), width=2)
    for n in project["nodes"]:
        x, y = pos[n["id"]]
        r = 6
        d.ellipse([x - r, y - r, x + r, y + r], fill=(17, 17, 17) if n.get("exterior") else (224, 122, 31),
                  outline=(17, 17, 17))
    canvas.thumbnail((width, width), Image.LANCZOS)
    canvas.save(out, optimize=True)


# --- checks, shared by pytest and the CLI ------------------------------------------------

def check_library(samples_dir: Optional[Path] = None) -> list[str]:
    """Return a list of problems (empty when the library is valid)."""
    import jsonschema

    import jgraph

    base = samples_dir or SAMPLES
    problems: list[str] = []
    index = json.loads((base / "index.json").read_text(encoding="utf-8"))
    jsonschema.validate(index, json.loads(MANIFEST_SCHEMA.read_text(encoding="utf-8")))
    project_schema = json.loads(PROJECT_SCHEMA.read_text(encoding="utf-8"))
    cat_ids = {c["id"] for c in index["categories"]}
    sample_ids = {s["id"] for s in index["samples"]}
    for c in index["categories"]:
        if c.get("featured") and c["featured"] not in sample_ids:
            problems.append(f"category {c['id']}: featured sample {c['featured']} is not in the library")
    seen = set()
    for s in index["samples"]:
        sid = s["id"]
        if sid in seen:
            problems.append(f"{sid}: duplicate id")
        seen.add(sid)
        if s["category"] not in cat_ids:
            problems.append(f"{sid}: unknown category {s['category']}")
        if not licence_ok(s["licence"]):
            problems.append(f"{sid}: licence {s['licence']} not allowed")
        for rel in [s["project"], s["thumbnail"], *[i["path"] for i in s["images"]]]:
            if not (base / rel).is_file():
                problems.append(f"{sid}: missing file {rel}")
        sizes = {}
        for im in s["images"]:
            p = base / im["path"]
            if p.is_file():
                w, h = image_size(p)
                sizes[im["id"]] = (w, h)
                if (w, h) != (im["width"], im["height"]):
                    problems.append(f"{sid}: {im['path']} is {w}x{h}, manifest says {im['width']}x{im['height']}")
        ppath = base / s["project"]
        if not ppath.is_file():
            continue
        project = json.loads(ppath.read_text(encoding="utf-8"))
        try:
            jsonschema.validate(project, project_schema)
        except jsonschema.ValidationError as e:
            problems.append(f"{sid}: project does not match jgraph.schema.json: {e.message}")
            continue
        p = jgraph.loads(ppath.read_text(encoding="utf-8"))
        if stats(project) != s["stats"]:
            problems.append(f"{sid}: stats {s['stats']} differ from the project {stats(project)}")
        floors = {f["id"]: f for f in project.get("floors") or []}
        for f in floors.values():
            if f.get("imageId") and f["imageId"] not in sizes:
                problems.append(f"{sid}: floor {f['id']} refers to unknown image {f['imageId']}")
        for n in project["nodes"]:
            f = floors.get(p.floor_of(n["id"]))
            if not f or not f.get("imageId") or f["imageId"] not in sizes:
                continue
            w, h = sizes[f["imageId"]]
            # the exterior may sit off the drawing, but not far off
            margin = 0.25 * max(w, h) if n.get("exterior") else 0
            if not (-margin <= n["x"] <= w + margin and -margin <= n["y"] <= h + margin):
                problems.append(f"{sid}: space {n['id']} at ({n['x']}, {n['y']}) is outside its image")
        if project["nodes"]:
            jgraph.measures(p)  # the graph must analyse without errors
    return problems
