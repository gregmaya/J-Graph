"""Territories: regions as spaces, shared land borders as links.

Source: Natural Earth (public domain), via https://github.com/nvkelso/natural-earth-vector.
Inputs (not committed; in ``data/naturalearth/`` or ``NATURALEARTH_DIR``), pinned by SHA-256:
``ne_10m_admin_1_states_provinces.geojson`` and ``ne_50m_admin_0_countries.geojson``.

The graph is the dual of the map, as a room-and-door graph is the dual of a plan:
each region is a space, and two regions are linked when they share a stretch of
land border (a point contact is not enough). Islands and exclaves are kept: each
group of regions cut off by water is joined to the nearest land by a **visual
link** (a sea crossing), until the map is one piece. Visual links never change
the access measures; they show in J-Graph's visual layer. Far-off islands (the
Canaries, San Andrés) are drawn in an inset, as national maps do.

Positions are projected with Web Mercator (EPSG:3857), fitted to the sample's
bounds, and written as pixels; the manifest keeps the bounds and projection.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
from pathlib import Path

from .common import REPO, SAMPLES, make_thumbnail, write_part, write_sample

CATEGORY = "territories"
DATA = Path(os.environ.get("NATURALEARTH_DIR", REPO / "data" / "naturalearth"))
PINS = {
    "ne_10m_admin_1_states_provinces.geojson": "22d0e3ad85eb3e27f17cabf8ba2d50e554fbc27a87796ff891d958185da62fb5",
    "ne_50m_admin_0_countries.geojson": "3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb",
}
SOURCE = {"name": "Natural Earth", "url": "https://www.naturalearthdata.com/"}
LICENCE = "LicenseRef-public-domain"
ATTRIBUTION = "Map data: Natural Earth (public domain). Drawn for J-Graph."

# a qualitative palette with enough distinct colours for Spain's communities
PALETTE = ["#e07a1f", "#3b6ea5", "#5a9a57", "#a5486e", "#8a6d3b", "#6b5aa5", "#3a9a9a", "#b5a12a",
           "#c0504d", "#4f81bd", "#9bbb59", "#8064a2", "#4bacc6", "#f79646", "#7f7f7f", "#2c4d75"]

# ISO 3166-2 codes of Spain's autonomous communities, by Natural Earth's `region` name
COMMUNITY = {
    "Andalucía": "AN", "Aragón": "AR", "Asturias": "AS", "Cantabria": "CB", "Castilla y León": "CL",
    "Castilla-La Mancha": "CM", "Cataluña": "CT", "Extremadura": "EX", "Galicia": "GA", "La Rioja": "RI",
    "Madrid": "MD", "Murcia": "MC", "Foral de Navarra": "NC", "País Vasco": "PV", "Valenciana": "VC",
}
COMMUNITY.update({"Islas Baleares": "IB", "Canary Is.": "CN", "Ceuta": "CE", "Melilla": "ML"})
PALETTE += ["#d4708f", "#6f8f3a", "#b07a4f", "#4a6c8c", "#9a5f9a"]


# --- inputs ----------------------------------------------------------------------------------

def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def check_inputs(data: Path = DATA) -> None:
    for name, want in PINS.items():
        p = data / name
        if not p.is_file():
            raise SystemExit(f"missing {p}: download it from "
                             f"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/{name}")
        if _sha256(p) != want:
            raise SystemExit(f"{p} has changed (sha256 {_sha256(p)}); review it before updating the pin")


def _features(data: Path, name: str):
    from shapely.geometry import shape

    for f in json.loads((data / name).read_text(encoding="utf-8"))["features"]:
        yield f["properties"], shape(f["geometry"])


# --- geometry ---------------------------------------------------------------------------------

def mercator(lon: float, lat: float) -> tuple[float, float]:
    """Web Mercator (EPSG:3857) in metres."""
    r = 6378137.0
    lat = max(min(lat, 85.0511), -85.0511)
    return r * math.radians(lon), r * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def shared_border(a, b, tol: float) -> bool:
    """True when two regions share a stretch of border longer than a point contact.

    Borders in generalised data don't always coincide exactly, so both shapes are
    grown by ``tol`` (degrees) and the overlap must be longer than ``4 × tol``, or,
    for a very small region (the Vatican, Monaco), than half that region's own size.
    """
    if not a.buffer(tol).intersects(b):
        return False
    overlap = a.buffer(tol).intersection(b.buffer(tol))
    if overlap.is_empty:
        return False
    x0, y0, x1, y1 = overlap.bounds

    def extent(g):
        gx0, gy0, gx1, gy1 = g.bounds
        return max(gx1 - gx0, gy1 - gy0)

    return max(x1 - x0, y1 - y0) > min(4 * tol, 0.5 * min(extent(a), extent(b)))


def adjacency(regions: dict, tol: float) -> list[tuple[str, str]]:
    ids = sorted(regions)
    out = []
    for i, a in enumerate(ids):
        for b in ids[i + 1:]:
            if shared_border(regions[a], regions[b], tol):
                out.append((a, b))
    return out


def sea_links(regions: dict, land_links: list) -> list[tuple[str, str]]:
    """Join the parts of the map that water separates, nearest first (Kruskal over parts).

    Distances are measured on the real geometry, in Web Mercator metres, between
    the closest pair of regions in two parts; each step adds one visual link.
    """
    import networkx as nx
    import numpy as np
    import shapely

    def to_metres(xy):  # vectorised Web Mercator
        r = 6378137.0
        lat = np.clip(xy[:, 1], -85.0511, 85.0511)
        return np.column_stack([r * np.radians(xy[:, 0]), r * np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))])

    G = nx.Graph()
    G.add_nodes_from(regions)
    G.add_edges_from(land_links)
    parts = [set(c) for c in nx.connected_components(G)]
    if len(parts) < 2:
        return []
    merc = {k: shapely.transform(g, to_metres) for k, g in regions.items()}
    pair = {}
    for i in range(len(parts)):
        for j in range(i + 1, len(parts)):
            pair[(i, j)] = min((merc[a].distance(merc[b]), a, b) for a in parts[i] for b in parts[j])
    root = list(range(len(parts)))

    def find(i):
        while root[i] != i:
            root[i] = root[root[i]]
            i = root[i]
        return i

    out = []
    for (i, j), (_, a, b) in sorted(pair.items(), key=lambda kv: kv[1][0]):
        if find(i) != find(j):
            root[find(i)] = find(j)
            out.append(tuple(sorted((a, b))))
    return sorted(out)


def inset(geom, src: tuple, dst: tuple, scale: float):
    """Move a far-off region into an inset: scale about ``src`` (lon, lat), then shift it to ``dst``."""
    from shapely import affinity

    g = affinity.scale(geom, xfact=scale, yfact=scale, origin=src)
    return affinity.translate(g, xoff=dst[0] - src[0], yoff=dst[1] - src[1])


class Frame:
    """Fits a lon/lat box to an image with Web Mercator (y down)."""

    def __init__(self, west, south, east, north, target=1100, margin=30):
        self.bounds = {"west": west, "south": south, "east": east, "north": north}
        x0, y0 = mercator(west, south)
        x1, y1 = mercator(east, north)
        self.x0, self.y1 = x0, y1
        self.s = (target - 2 * margin) / max(x1 - x0, y1 - y0)
        self.m = margin
        self.size = (int(round((x1 - x0) * self.s + 2 * margin)), int(round((y1 - y0) * self.s + 2 * margin)))

    def px(self, lon, lat):
        x, y = mercator(lon, lat)
        return (round((x - self.x0) * self.s + self.m, 1), round((self.y1 - y) * self.s + self.m, 1))


def render(frame: Frame, focus: dict, context: list, out: Path, insets=()) -> tuple[int, int]:
    """Sea, neighbouring land in grey, the sample's regions in white with grey borders.

    ``insets`` are lon/lat boxes (west, south, east, north) drawn as frames around inset regions.
    """
    from PIL import Image, ImageDraw

    W, H = frame.size
    im = Image.new("RGB", (W, H), (234, 240, 244))
    d = ImageDraw.Draw(im)

    def polys(g):
        return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon"]

    def draw(g, fill, outline, width=1):
        for p in polys(g):
            pts = [frame.px(x, y) for x, y in p.exterior.coords]
            if len(pts) > 2:
                d.polygon(pts, fill=fill, outline=outline, width=width)

    for g in context:
        draw(g, (226, 226, 222), (190, 190, 186))
    for g in focus.values():
        draw(g, (255, 255, 255), (150, 150, 150))
    for w, s_, e, n in insets:
        (x0, y1), (x1, y0) = frame.px(w, s_), frame.px(e, n)
        d.rectangle([x0, y0, x1, y1], outline=(120, 120, 120), width=1)
    im.save(out, optimize=True)
    return W, H


# --- samples -------------------------------------------------------------------------------

def _project(name, frame, regions, links, labels, groups=None, group_of=None, origins=(), colour_by="group",
             visual=()):
    from shapely.geometry import Point  # noqa: F401  (shapely needed for representative_point)

    nodes = []
    for rid in sorted(regions, key=lambda r: labels[r]):
        g = regions[rid]
        part = max(getattr(g, "geoms", [g]), key=lambda p: p.area)
        x, y = frame.px(*part.representative_point().coords[0])
        nodes.append({"id": labels[rid], "label": labels[rid], "x": x, "y": y,
                      "group": group_of(rid) if group_of else None, "floor": "f1"})
    return {
        "format": 1, "name": name, "plan": None, "images": [],
        "floors": [{"id": "f1", "name": "Map", "imageId": "map", "crop": None}],
        "nodes": nodes,
        "links": sorted([{"a": labels[a], "b": labels[b], "kind": "access"} for a, b in links]
                        + [{"a": labels[a], "b": labels[b], "kind": "visual"} for a, b in visual],
                        key=lambda l: (l["kind"], l["a"], l["b"])),
        "groups": groups or [],
        "origins": list(origins),
        "settings": {"visualLayer": bool(visual), "countSelf": False, "colourBy": colour_by,
                     "planOpacity": 0.9, "planVisible": True},
    }


def spain(data: Path):
    provinces, names, comm = {}, {}, {}
    context = []
    for p, g in _features(data, "ne_10m_admin_1_states_provinces.geojson"):
        code = p.get("iso_3166_2") or ""
        if p.get("iso_a2") == "ES":
            provinces[code] = g
            names[code] = p["name"]
            comm[code] = p["region"]
    for p, g in _features(data, "ne_50m_admin_0_countries.geojson"):
        if p.get("ISO_A2_EH") in {"PT", "FR", "AD", "MA", "DZ", "GI"}:
            context.append(g)
    return provinces, names, comm, context


def colombia(data: Path):
    """Colombia's departments and Bogotá (Natural Earth gives Bogotá Cundinamarca's code; it is DC)."""
    depts, names, context = {}, {}, []
    for p, g in _features(data, "ne_10m_admin_1_states_provinces.geojson"):
        if p.get("iso_a2") != "CO" or not p.get("name"):
            continue
        code = "DC" if p["name"] == "Bogota" else (p.get("iso_3166_2") or "").split("-")[-1]
        depts[code] = g
        names[code] = p["name"]
    for p, g in _features(data, "ne_50m_admin_0_countries.geojson"):
        if p.get("ISO_A2_EH") in {"VE", "BR", "PE", "EC", "PA"}:
            context.append(g)
    return depts, names, context


def europe(data: Path):
    countries, names, sub = {}, {}, {}
    context = []
    box = None
    from shapely.geometry import box as bbox

    box = bbox(-25, 34, 45, 71.5)
    for p, g in _features(data, "ne_50m_admin_0_countries.geojson"):
        code = p.get("ISO_A2_EH")
        clipped = g.intersection(box)
        if clipped.is_empty:
            continue
        if p.get("CONTINENT") == "Europe" and code and code != "-99":
            countries[code] = clipped
            names[code] = p["NAME"]
            sub[code] = p["SUBREGION"]
        else:
            context.append(clipped)
    return countries, names, sub, context


def _connected_core(regions: dict, links: list) -> tuple[dict, list, list]:
    """Leave out regions with no land border at all; return them (islands).

    Groups of regions that border each other but not the rest (the UK and Ireland)
    stay, as a separate part of the graph; J-Graph says so and greys them out.
    """
    linked = {x for l in links for x in l}
    dropped = sorted(set(regions) - linked)
    return {k: v for k, v in regions.items() if k in linked}, links, dropped


def build(data: Path = DATA) -> list[dict]:
    from shapely.ops import unary_union

    check_inputs(data)
    out = SAMPLES / CATEGORY
    out.mkdir(parents=True, exist_ok=True)
    records, notes = [], []

    def save(sid, title, description, level, frame, focus, context, project, tags, extra_note, insets=()):
        png = out / f"{sid}.png"
        W, H = render(frame, focus, context, png, insets)
        thumb = out / f"{sid}.thumb.png"
        make_thumbnail(png, project, thumb)
        rec = write_sample(CATEGORY, {
            "id": sid, "title": title, "description": description,
            "source": SOURCE, "licence": LICENCE, "attribution": ATTRIBUTION,
            "images": [{"id": "map", "path": f"{CATEGORY}/{png.name}", "width": W, "height": H}],
            "bounds": frame.bounds, "projection": "EPSG:3857",
            "thumbnail": f"{CATEGORY}/{thumb.name}", "level": level, "tags": tags, "rootHint": None,
        }, project)
        records.append(rec)
        notes.append(f"- `{sid}`: {len(project['nodes'])} spaces, {len(project['links'])} links. {extra_note}")

    def with_insets(regions: dict, moves: dict) -> dict:
        """Regions as drawn: those in ``moves`` (id -> (src, dst, scale)) go into an inset."""
        from shapely.geometry import MultiPolygon

        def main_parts(g):  # drop specks (outlying cays) that would stretch the inset
            parts = list(getattr(g, "geoms", [g]))
            big = max(p.area for p in parts)
            keep = [p for p in parts if p.area >= 0.01 * big]
            return keep[0] if len(keep) == 1 else MultiPolygon(keep)

        return {k: (inset(main_parts(g), *moves[k]) if k in moves else g) for k, g in regions.items()}

    def inset_box(drawn: dict, keys, pad: float):
        x0, y0, x1, y1 = unary_union([drawn[k] for k in keys]).bounds
        return (x0 - pad, y0 - pad, x1 + pad, y1 + pad)

    def sea_note(visual, labels):
        return ("Sea crossings (visual links): " + ", ".join(f"{labels[a]}–{labels[b]}" for a, b in visual) + "."
                if visual else "No sea crossings needed.")

    # Spain: provinces and communities; islands, Ceuta and Melilla joined across the sea
    provinces, pnames, comm, context = spain(data)
    frame = Frame(-9.9, 34.6, 4.6, 44.0)
    canaries = ((-15.7, 28.4), (-8.2, 35.45), 0.5)     # src, dst, scale: an inset in the Atlantic
    pmoves = {c: canaries for c in ("ES-GC", "ES-TF")}
    plinks = adjacency(provinces, tol=0.005)
    pvis = sea_links(provinces, plinks)                 # measured on the real positions
    pdrawn = with_insets(provinces, pmoves)
    communities = sorted(set(comm.values()))
    gid = {c: f"g{i + 1}" for i, c in enumerate(communities)}
    groups = [{"id": gid[c], "name": c, "color": PALETTE[i % len(PALETTE)]} for i, c in enumerate(communities)]
    plabels = {c: c.split("-")[1] for c in provinces}
    proj = _project("Spain: provinces by shared border", frame, pdrawn, plinks, plabels,
                    groups, lambda c: gid[comm[c]], origins=["M"], visual=pvis)
    save("spain-provinces", "Spain: provinces by shared border",
         f"Spain's {len(provinces) - 2} provinces and its two cities in Africa (Ceuta, Melilla). Two are linked "
         "when they share a land border; the islands, Ceuta and Melilla are joined to the nearest land by visual "
         "links (sea crossings), which don't change the measures. Labels are the ISO codes (M Madrid, B Barcelona, "
         "SE Sevilla…). Root: Madrid. Coloured by autonomous community. The Canaries are in an inset.",
         "advanced", frame, pdrawn, context, proj, ["map", "Spain", "borders", "islands"],
         sea_note(pvis, plabels), insets=[inset_box(pdrawn, pmoves, 0.25)])

    regions = {COMMUNITY[c]: unary_union([g for k, g in provinces.items() if comm[k] == c]) for c in communities}
    clinks = adjacency(regions, tol=0.005)
    cvis = sea_links(regions, clinks)
    cdrawn = with_insets(regions, {"CN": canaries})
    proj = _project("Spain: autonomous communities by shared border", frame, cdrawn, clinks,
                    {k: k for k in regions}, origins=["MD"], colour_by="integration", visual=cvis)
    save("spain-communities", "Spain: autonomous communities by shared border",
         "Spain's 17 autonomous communities and 2 autonomous cities, linked where they share a land border; the "
         "islands, Ceuta and Melilla are joined to the nearest land by visual links (sea crossings). Labels are "
         "the ISO codes (MD Madrid, CT Cataluña, AN Andalucía, IB Baleares…). Root: Madrid.",
         "intermediate", frame, cdrawn, context, proj, ["map", "Spain", "borders", "islands"],
         sea_note(cvis, {k: k for k in regions}), insets=[inset_box(cdrawn, ["CN"], 0.25)])

    # Colombia: departments; San Andrés y Providencia in an inset
    depts, dnames, cctx = colombia(data)
    frame = Frame(-79.3, -4.4, -66.7, 12.6)
    dlinks = adjacency(depts, tol=0.005)
    dvis = sea_links(depts, dlinks)
    dmoves = {"SAP": ((-81.55, 12.95), (-78.2, 11.3), 2.5)}  # enlarged 2.5×: the islands are tiny
    ddrawn = with_insets(depts, dmoves)
    proj = _project("Colombia: departments by shared border", frame, ddrawn, dlinks, {c: c for c in depts},
                    origins=["DC"], colour_by="integration", visual=dvis)
    save("colombia-departments", "Colombia: departments by shared border",
         f"{len(depts) - 1} departments and Bogotá (DC), linked where they share a land border; San Andrés y "
         "Providencia (SAP, in an inset) is joined to the nearest land by a visual link (a sea crossing). "
         "Labels are the ISO codes (ANT Antioquia, VAC Valle del Cauca, CUN Cundinamarca…). Root: Bogotá.",
         "advanced", frame, ddrawn, cctx, proj, ["map", "Colombia", "borders", "islands"],
         sea_note(dvis, {c: c for c in depts}) + " Natural Earth gives Bogotá Cundinamarca's code; here it is DC.",
         insets=[inset_box(ddrawn, ["SAP"], 0.2)])

    # Europe: countries by land border, islands by sea
    countries, cnames, sub, ctx = europe(data)
    frame = Frame(-25, 34, 45, 71.5)
    elinks = adjacency(countries, tol=0.02)
    evis = sea_links(countries, elinks)
    subs = sorted(set(sub[c] for c in countries))
    sgid = {s: f"g{i + 1}" for i, s in enumerate(subs)}
    sgroups = [{"id": sgid[s], "name": s, "color": PALETTE[i]} for i, s in enumerate(subs)]
    proj = _project("Europe: countries by land border", frame, countries, elinks, {c: c for c in countries},
                    sgroups, lambda c: sgid[sub[c]], origins=["DE"], visual=evis)
    save("europe-countries", "Europe: countries by land border",
         f"{len(countries)} European countries (Natural Earth's list), linked where they share a land border; "
         "islands and island groups (the UK and Ireland, Iceland, Malta…) are joined to the nearest land by "
         "visual links (sea crossings), which don't change the measures. Labels are ISO codes. Root: Germany.",
         "advanced", frame, countries, ctx, proj, ["map", "Europe", "borders", "islands"],
         sea_note(evis, {c: c for c in countries})
         + " Map clipped to 25°W–45°E, 34°N–71.5°N; Russia appears as its European part.")

    write_part(CATEGORY, records)
    (out / "PROVENANCE.md").write_text("\n".join([
        "# Territories: provenance", "",
        "Built by `python/samples/territories.py` from Natural Earth (public domain),",
        "downloaded from https://github.com/nvkelso/natural-earth-vector (`geojson/`).", "",
        "## Inputs (SHA-256)", "", *[f"- `{k}`: `{v}`" for k, v in PINS.items()], "",
        "## Rules", "",
        "- Regions are spaces; two are linked (access) when they share a stretch of land border",
        "  (both shapes grown by a small tolerance; a point contact is not a link).",
        "- Parts of the map separated by water are joined by visual links (sea crossings): repeatedly, the",
        "  two closest regions in different parts (real positions, Web Mercator distance) until one piece.",
        "- Far-off islands are drawn in an inset (Canaries, San Andrés); their links use the real positions.",
        "- Positions: each region's representative point (largest part), Web Mercator fitted to the bounds.",
        "- Background: our own drawing; sea, neighbouring land, and the regions.",
        "- Natural Earth is simplified (1:10m for provinces and departments, 1:50m for countries): a very",
        "  short real border can be missed (e.g. Bogotá also touches Huila in Sumapaz).", "",
        "## This build", "", *notes, "",
    ]), encoding="utf-8")
    return records
