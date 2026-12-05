"""Madrid's districts and neighbourhoods (barrios), by shared border.

Source: Ayuntamiento de Madrid, "Límites administrativos actuales"
(https://datos.madrid.es/, dataset 900012-0-limites-administrativos-mapas), CC BY 4.0.
Inputs (not committed; in ``data/madrid/`` or ``MADRID_DIR``), pinned by SHA-256:
``Barrios.topo.json`` and ``Distritos.topo.json`` (the TopoJSON downloads, in lon/lat).

TopoJSON stores each border once, as an "arc" shared by the two areas on either
side, so adjacency is exact: two areas are linked when they share an arc. A corner
contact is not an arc and makes no link.
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path

from .common import REPO, SAMPLES, make_thumbnail, write_part, write_sample
from .territories import Frame

CATEGORY = "territories"
DATA = Path(os.environ.get("MADRID_DIR", REPO / "data" / "madrid"))
BASE_URL = "https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/LIMITES_ADMINISTRATIVOS"
PINS = {
    "Barrios.topo.json": "92a16bbe7c790cb53650ed538aae68fb82da5ec8ac249c400dd2503925920ac7",
    "Distritos.topo.json": "b2082936d7c8c051824d2c1a2aefeb1fdfda94f71b308f6b75c385f01707c616",
}
SOURCE = {"name": "Ayuntamiento de Madrid, datos abiertos",
          "url": "https://datos.madrid.es/dataset/900012-0-limites-administrativos-mapas"}
LICENCE = "CC-BY-4.0"
ATTRIBUTION = "Boundaries: Ayuntamiento de Madrid (datos.madrid.es), CC BY 4.0. Drawn for J-Graph."

# short labels for the 21 districts, by official district code
DISTRICT = {
    "01": "CEN", "02": "ARG", "03": "RET", "04": "SAL", "05": "CHM", "06": "TET", "07": "CHB",
    "08": "FUE", "09": "MON", "10": "LAT", "11": "CAR", "12": "USE", "13": "PVA", "14": "MOR",
    "15": "CLI", "16": "HOR", "17": "VIL", "18": "VVA", "19": "VIC", "20": "SBL", "21": "BAR",
}
PALETTE = ["#e07a1f", "#3b6ea5", "#5a9a57", "#a5486e", "#8a6d3b", "#6b5aa5", "#3a9a9a", "#b5a12a",
           "#c0504d", "#4f81bd", "#9bbb59", "#8064a2", "#4bacc6", "#f79646", "#7f7f7f", "#2c4d75",
           "#d4708f", "#6f8f3a", "#b07a4f", "#4a6c8c", "#9a5f9a"]


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check_inputs(data: Path = DATA) -> None:
    for name, want in PINS.items():
        p = data / name
        if not p.is_file():
            layer = name.split(".")[0]
            raise SystemExit(f"missing {p}: download {BASE_URL}/{layer}/TopoJSON/{layer}.json")
        if _sha256(p) != want:
            raise SystemExit(f"{p} has changed (sha256 {_sha256(p)}); review it before updating the pin")


# --- TopoJSON -------------------------------------------------------------------------------

def decode(topo: dict):
    """Yield (properties, shapely geometry, set of arc ids) for each geometry in a TopoJSON file."""
    from shapely.geometry import MultiPolygon, Polygon

    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:  # delta-encoded, quantized
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)

    def ring(ids):
        pts = []
        for i in ids:
            seg = arcs[i] if i >= 0 else list(reversed(arcs[~i]))
            pts.extend(seg if not pts else seg[1:])
        return pts

    obj = next(iter(topo["objects"].values()))
    for g in obj["geometries"]:
        if g["type"] == "Polygon":
            polys = [g["arcs"]]
        elif g["type"] == "MultiPolygon":
            polys = g["arcs"]
        else:
            continue
        shape = MultiPolygon([Polygon(ring(p[0]), [ring(h) for h in p[1:]]) for p in polys])
        used = {i if i >= 0 else ~i for p in polys for r in p for i in r}
        yield g.get("properties") or {}, (shape.geoms[0] if len(shape.geoms) == 1 else shape), used


def shared_arc_links(areas: dict) -> list[tuple[str, str]]:
    """Two areas are neighbours when they share a border arc."""
    by_arc: dict[int, set] = {}
    for key, (_, arcs) in areas.items():
        for a in arcs:
            by_arc.setdefault(a, set()).add(key)
    links = set()
    for owners in by_arc.values():
        owners = sorted(owners)
        for i, a in enumerate(owners):
            for b in owners[i + 1:]:
                links.add((a, b))
    return sorted(links)


# --- build ----------------------------------------------------------------------------------

def _render(frame: Frame, fine: dict, coarse: dict, out: Path) -> tuple[int, int]:
    from PIL import Image, ImageDraw

    W, H = frame.size
    im = Image.new("RGB", (W, H), (240, 240, 236))
    d = ImageDraw.Draw(im)

    def rings(g):
        for p in getattr(g, "geoms", [g]):
            yield [frame.px(x, y) for x, y in p.exterior.coords]

    for g in fine.values():
        for pts in rings(g):
            d.polygon(pts, fill=(255, 255, 255), outline=(170, 170, 170))
    for g in coarse.values():
        for pts in rings(g):
            d.line(pts + [pts[0]], fill=(90, 90, 90), width=2)
    im.save(out, optimize=True)
    return W, H


def _project(name, frame, areas, links, labels, groups=None, group_of=None, origins=(), colour_by="group"):
    nodes = []
    for key in sorted(areas, key=lambda k: labels[k]):
        g = areas[key][0]
        part = max(getattr(g, "geoms", [g]), key=lambda p: p.area)
        x, y = frame.px(*part.representative_point().coords[0])
        nodes.append({"id": labels[key], "label": labels[key], "x": x, "y": y,
                      "group": group_of(key) if group_of else None, "floor": "f1"})
    return {
        "format": 1, "name": name, "plan": None, "images": [],
        "floors": [{"id": "f1", "name": "Map", "imageId": "map", "crop": None}],
        "nodes": nodes,
        "links": [{"a": labels[a], "b": labels[b], "kind": "access"} for a, b in links],
        "groups": groups or [], "origins": list(origins),
        "settings": {"visualLayer": False, "countSelf": False, "colourBy": colour_by,
                     "planOpacity": 0.9, "planVisible": True},
    }


def build(data: Path = DATA) -> list[dict]:
    check_inputs(data)
    barrios = {p["COD_BAR"]: (g, arcs) for p, g, arcs in decode(json.loads((data / "Barrios.topo.json").read_text("utf-8")))}
    bnames = {p["COD_BAR"]: p["NOMBRE"] for p, _, _ in decode(json.loads((data / "Barrios.topo.json").read_text("utf-8")))}
    districts = {p["COD_DIS_TX"].zfill(2): (g, arcs)
                 for p, g, arcs in decode(json.loads((data / "Distritos.topo.json").read_text("utf-8")))}
    dnames = {p["COD_DIS_TX"].zfill(2): p["NOMBRE"]
              for p, _, _ in decode(json.loads((data / "Distritos.topo.json").read_text("utf-8")))}
    assert set(districts) == set(DISTRICT), sorted(districts)

    xs, ys = [], []
    for g, _ in districts.values():
        x0, y0, x1, y1 = g.bounds
        xs += [x0, x1]
        ys += [y0, y1]
    pad = 0.01
    frame = Frame(min(xs) - pad, min(ys) - pad, max(xs) + pad, max(ys) + pad, target=1100)
    out = SAMPLES / CATEGORY
    out.mkdir(parents=True, exist_ok=True)
    records, notes = [], []

    def save(sid, title, description, level, fine, coarse, project, tags):
        png = out / f"{sid}.png"
        W, H = _render(frame, fine, coarse, png)
        thumb = out / f"{sid}.thumb.png"
        make_thumbnail(png, project, thumb)
        records.append(write_sample(CATEGORY, {
            "id": sid, "title": title, "description": description,
            "source": SOURCE, "licence": LICENCE, "attribution": ATTRIBUTION,
            "images": [{"id": "map", "path": f"{CATEGORY}/{png.name}", "width": W, "height": H}],
            "bounds": frame.bounds, "projection": "EPSG:3857",
            "thumbnail": f"{CATEGORY}/{thumb.name}", "level": level, "tags": tags, "rootHint": None,
        }, project))
        notes.append(f"- `{sid}`: {len(project['nodes'])} spaces, {len(project['links'])} links.")

    # districts
    dlinks = shared_arc_links(districts)
    proj = _project("Madrid: districts by shared border", frame, districts, dlinks, DISTRICT,
                    origins=["CEN"], colour_by="integration")
    save("madrid-districts", "Madrid: districts by shared border",
         "Madrid's 21 districts, linked where they share a border. Labels: CEN Centro, SAL Salamanca, "
         "FUE Fuencarral-El Pardo… Root: Centro.",
         "intermediate", {k: v[0] for k, v in districts.items()}, {}, proj, ["map", "city", "Madrid", "borders"])

    # barrios, grouped by district, rooted at Sol (kilometre zero)
    blinks = shared_arc_links(barrios)
    gids = {code: f"g{code}" for code in DISTRICT}
    groups = [{"id": gids[c], "name": dnames[c], "color": PALETTE[i % len(PALETTE)]} for i, c in enumerate(sorted(DISTRICT))]
    sol = next(k for k, n in bnames.items() if n.strip().lower() == "sol")
    proj = _project("Madrid: neighbourhoods (barrios) by shared border", frame, barrios, blinks,
                    {k: k for k in barrios}, groups, lambda k: gids[k[:2]], origins=[sol])
    save("madrid-barrios", "Madrid: neighbourhoods (barrios) by shared border",
         f"Madrid's {len(barrios)} barrios, linked where they share a border, coloured by district. Labels "
         f"are the official codes: district then barrio ({sol} Sol, 011 Palacio, 041 Recoletos…). Root: Sol, "
         "the Puerta del Sol (kilometre zero).",
         "advanced", {k: v[0] for k, v in barrios.items()}, {k: v[0] for k, v in districts.items()}, proj,
         ["map", "city", "Madrid", "borders"])

    write_part(CATEGORY, records, adapter="madrid")
    (out / "PROVENANCE.madrid.md").write_text("\n".join([
        "# Madrid: provenance", "",
        "Built by `python/samples/madrid.py` from the Ayuntamiento de Madrid's open data,",
        "dataset *Límites administrativos actuales* (CC BY 4.0), TopoJSON downloads:",
        f"{BASE_URL}/Barrios/TopoJSON/Barrios.json and …/Distritos/TopoJSON/Distritos.json.", "",
        "## Inputs (SHA-256)", "", *[f"- `{k}`: `{v}`" for k, v in PINS.items()], "",
        "## Rules", "",
        "- Areas are spaces; two are linked when they share a border arc in the TopoJSON (exact; corners don't count).",
        "- Positions: each area's representative point; Web Mercator fitted to the city's bounds.",
        "- Background: our own drawing (barrios in grey, district borders darker).", "",
        "## This build", "", *notes, "",
    ]), encoding="utf-8")
    return records
