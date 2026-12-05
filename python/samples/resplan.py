"""Everyday dwellings from ResPlan (https://github.com/m-agour/ResPlan).

Inputs (not committed; put them in ``data/resplan/`` or point ``RESPLAN_DIR`` at them):
``ResPlan.zip`` and the ``ResPlan.pkl`` inside it, ``resplan_utils.py``, ``split.json``.
Each is pinned by SHA-256 below; the adapter refuses files that have changed.

Safety: ``ResPlan.pkl`` is a Python pickle, and unpickling can run code. Its
opcodes were scanned without unpickling: it only refers to ``shapely.io.from_wkb``
(geometry from stored bytes) and two numpy number constructors. It is opened
with an unpickler that allows exactly those and refuses anything else.
``resplan_utils.py`` (MIT) was read before use; only its geometry functions run.

Graph rules (see PROVENANCE.md):
- spaces: ResPlan's strict ``plan_to_graph`` rooms (living areas merged into one),
  placed at each room's representative point (inside even L-shaped rooms);
- the front door becomes the exterior, placed just outside the plan;
- access links: ``via_door``, ``via_opening`` (wall-free shared boundary) and
  ``direct`` (front door to room). A balcony with no door is reached through one
  of its windows (a glazed balcony door): the window from the living room, else the
  kitchen, else a bedroom. Every other ``via_window`` is a visual link;
- ``adjacency`` (rooms that only share a wall) is never used; plans that needed a
  ``fallback`` link are skipped.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import pickle
import sys
from pathlib import Path

from .common import REPO, SAMPLES, make_thumbnail, write_part, write_sample

CATEGORY = "dwellings"
DATA = Path(os.environ.get("RESPLAN_DIR", REPO / "data" / "resplan"))
PINS = {
    "ResPlan.zip": "f718de8865e51bbe93b49b584798e3c536ed6b4b8a5d32f01b56812f389aeb46",
    "resplan_utils.py": "485c97b114d84189a95b7e11b82786d599e6e155167ed3942b0402388b250fd1",
    "split.json": "7761df4ad4c860d7e89d1ef9c7004737cd407615b66ed9cde676d7087108c9a7",
}
ALLOWED_GLOBALS = {("shapely.io", "from_wkb"), ("numpy._core.multiarray", "scalar"), ("numpy", "dtype")}

SOURCE = {"name": "ResPlan dataset", "url": "https://github.com/m-agour/ResPlan"}
LICENCE = "CC-BY-4.0"
ATTRIBUTION = "Plan geometry: ResPlan dataset (github.com/m-agour/ResPlan), CC BY 4.0. Redrawn for J-Graph."

ACCESS = {"via_door", "via_opening", "direct"}
SHORT = {"living": "Liv", "kitchen": "Kit", "bedroom": "Bed", "bathroom": "Bath",
         "balcony": "Bal", "storage": "Sto", "stair": "St"}
GROUPS = [
    ("g-day", "Living and kitchen", "#e07a1f", {"living", "kitchen"}),
    ("g-bed", "Bedrooms", "#3b6ea5", {"bedroom"}),
    ("g-wet", "Bathrooms", "#5a9a57", {"bathroom"}),
    ("g-out", "Balconies", "#8a6d3b", {"balcony"}),
    ("g-svc", "Storage and stairs", "#6b5aa5", {"storage", "stair"}),
]
NUMBER_WORDS = ["Studio", "One-bedroom", "Two-bedroom", "Three-bedroom", "Four-bedroom", "Five-bedroom"]


# --- inputs ---------------------------------------------------------------------------------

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
            raise SystemExit(f"missing {p} (see the module docstring)")
        if _sha256(p) != want:
            raise SystemExit(f"{p} has changed (sha256 {_sha256(p)}); review it before updating the pin")


class _Restricted(pickle.Unpickler):
    def find_class(self, module, name):
        if (module, name) not in ALLOWED_GLOBALS:
            raise pickle.UnpicklingError(f"refused to load {module}.{name}")
        return super().find_class(module, name)


def load_plans(data: Path = DATA) -> list:
    with open(data / "ResPlan.pkl", "rb") as f:
        return _Restricted(f).load()


def plan_to_graph(plan, data: Path = DATA):
    """ResPlan's own strict graph construction (pinned, reviewed source)."""
    if str(data) not in sys.path:
        sys.path.insert(0, str(data))
    from resplan_utils import plan_to_graph as p2g  # noqa: E402

    return p2g(plan)


# --- graph -> project --------------------------------------------------------------------------

def _rep_point(geom):
    if geom.geom_type == "MultiPolygon":
        geom = max(geom.geoms, key=lambda g: g.area)
    return geom.representative_point() if hasattr(geom, "representative_point") else geom.centroid


def _rings(n_nodes: int, n_links: int) -> int:
    return n_links - n_nodes + 1


BALCONY_DOOR_FROM = ["living", "kitchen", "bedroom", "stair", "storage", "bathroom"]


def edge_kinds(G) -> dict:
    """Kind of every usable edge: 'access' or 'visual' (adjacency and fallback are left out)."""
    types = {n: d["type"] for n, d in G.nodes(data=True)}
    kinds = {}
    for u, v, d in G.edges(data=True):
        t = d["type"]
        if t in ACCESS:
            kinds[(u, v)] = "access"
        elif t == "via_window":
            kinds[(u, v)] = "visual"
    # a balcony with no door: one of its windows is the (glazed) door
    for b in (n for n in G.nodes if types[n] == "balcony"):
        mine = [(e, k) for e, k in kinds.items() if b in e]
        if any(k == "access" for _, k in mine):
            continue
        windows = [e for e, k in mine if k == "visual"]
        if not windows:
            continue

        def rank(e):
            other = e[0] if e[1] == b else e[1]
            t = types[other]
            return (BALCONY_DOOR_FROM.index(t) if t in BALCONY_DOOR_FROM else 99, other)

        kinds[min(windows, key=rank)] = "access"
    return kinds


def access_graph_ok(G) -> tuple[bool, str]:
    """Whether a ResPlan graph can become a sample: front door, no fallback, connected by access."""
    import networkx as nx

    types = {n: d["type"] for n, d in G.nodes(data=True)}
    if not any(t == "front_door" for t in types.values()):
        return False, "no front door"
    if any(d["type"] == "fallback" for *_, d in G.edges(data=True)):
        return False, "needed a fallback link"
    A = nx.Graph()
    A.add_nodes_from(G.nodes)
    A.add_edges_from(e for e, k in edge_kinds(G).items() if k == "access")
    if not nx.is_connected(A):
        return False, "not connected by access links"
    return True, ""


def layout(plan, G, target: int = 900, margin: int = 40):
    """Pixel transform (y flipped: ResPlan's y axis points up) and the exterior position."""
    inner = plan["inner"]
    minx, miny, maxx, maxy = inner.bounds
    for key in ("wall", "door", "window", "front_door", "balcony"):
        g = plan.get(key)
        if g is not None and not g.is_empty:
            a, b, c, d = g.bounds
            minx, miny, maxx, maxy = min(minx, a), min(miny, b), max(maxx, c), max(maxy, d)
    size = max(maxx - minx, maxy - miny)
    # exterior: from the plan's centre out through the front door, just past the outline
    fd = [d["geometry"] for _, d in G.nodes(data=True) if d["type"] == "front_door"][0]
    c = fd.centroid
    o = inner.centroid
    dx, dy = c.x - o.x, c.y - o.y
    norm = math.hypot(dx, dy) or 1.0
    step = 0.09 * size
    ex, ey = c.x + dx / norm * step, c.y + dy / norm * step
    minx, miny, maxx, maxy = min(minx, ex), min(miny, ey), max(maxx, ex), max(maxy, ey)
    s = (target - 2 * margin) / max(maxx - minx, maxy - miny)
    W = int(round((maxx - minx) * s + 2 * margin))
    H = int(round((maxy - miny) * s + 2 * margin))

    def px(x, y):
        return (round((x - minx) * s + margin, 1), round((maxy - y) * s + margin, 1))

    return px, (W, H), (ex, ey), s


def to_project(plan, G, plan_id: int) -> dict:
    """A J-Graph project (format 1, no embedded image) for one ResPlan plan."""
    px, (W, H), (ex, ey), _ = layout(plan, G)
    types = {n: d["type"] for n, d in G.nodes(data=True)}
    rooms = [n for n in G.nodes if types[n] != "front_door"]
    # stable order and labels: by type, then by position (top-left first)
    order = list(SHORT)

    def key(n):
        p = _rep_point(G.nodes[n]["geometry"])
        return (order.index(types[n]) if types[n] in order else 99, -round(p.y, 3), round(p.x, 3))

    rooms.sort(key=key)
    counts = {t: sum(1 for n in rooms if types[n] == t) for t in set(types[n] for n in rooms)}
    seen: dict[str, int] = {}
    ids: dict[str, str] = {}
    nodes = []
    for n in rooms:
        t = types[n]
        seen[t] = seen.get(t, 0) + 1
        label = SHORT.get(t, t[:3].title()) + (str(seen[t]) if counts[t] > 1 else "")
        ids[n] = label
        x, y = px(*_rep_point(G.nodes[n]["geometry"]).coords[0])
        group = next((gid for gid, _, _, ts in GROUPS if t in ts), None)
        nodes.append({"id": label, "label": label, "x": x, "y": y, "group": group, "floor": "f1"})
    xx, xy = px(ex, ey)
    nodes.append({"id": "X", "label": "X", "x": xx, "y": xy, "group": None, "exterior": True, "floor": "f1"})
    for n in G.nodes:
        if types[n] == "front_door":
            ids[n] = "X"

    links, seen_links = [], set()
    for (u, v), kind in edge_kinds(G).items():
        a, b = ids[u], ids[v]
        if a == b:
            continue
        k = (kind, *sorted((a, b)))
        if k in seen_links:
            continue
        seen_links.add(k)
        links.append({"a": a, "b": b, "kind": kind})
    links.sort(key=lambda l: (l["kind"], l["a"], l["b"]))

    used = {n["group"] for n in nodes}
    groups = [{"id": gid, "name": name, "color": col} for gid, name, col, _ in GROUPS if gid in used]
    beds = counts.get("bedroom", 0)
    # no floor area in the title: ResPlan's `area` may include more than the flat itself
    title = f"{NUMBER_WORDS[min(beds, len(NUMBER_WORDS) - 1)]} flat (ResPlan {plan_id})"
    return {
        "format": 1,
        "name": title,
        "plan": None,
        "images": [],
        "floors": [{"id": "f1", "name": "Plan", "imageId": "plan", "crop": None}],
        "nodes": nodes,
        "links": links,
        "groups": groups,
        "origins": [],
        "settings": {"visualLayer": False, "countSelf": False, "colourBy": "group",
                     "planOpacity": 0.55, "planVisible": True},
        "_size": (W, H),
        "_title": title,
    }


def render(plan, G, out: Path) -> tuple[int, int]:
    """Our own drawing of the plan: rooms white, balconies grey, walls black, openings light."""
    from PIL import Image, ImageDraw

    px, (W, H), _, s = layout(plan, G)
    im = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(im)

    def polys(geom):
        if geom is None or geom.is_empty:
            return []
        gs = getattr(geom, "geoms", [geom])
        return [g for g in gs if g.geom_type == "Polygon"]

    def fill(geom, colour, outline=None):
        for p in polys(geom):
            d.polygon([px(*c) for c in p.exterior.coords], fill=colour, outline=outline)
            for hole in p.interiors:
                d.polygon([px(*c) for c in hole.coords], fill="white")

    fill(plan.get("balcony"), (236, 236, 236))
    fill(plan.get("wall"), (30, 30, 30))
    fill(plan.get("window"), (205, 218, 228), (120, 140, 160))
    fill(plan.get("door"), (255, 255, 255), (170, 170, 170))
    fill(plan.get("front_door"), (255, 255, 255), (120, 120, 120))
    im.save(out, optimize=True)
    return W, H


# --- curation ------------------------------------------------------------------------------------

def _stratum(n_spaces: int, rings: int) -> tuple[int, int]:
    size = 0 if n_spaces <= 8 else 1 if n_spaces <= 11 else 2
    return size, 0 if rings == 0 else 1


def _level(n_spaces: int, rings: int) -> str:
    if n_spaces <= 8 and rings == 0:
        return "beginner"
    if n_spaces >= 12 or rings >= 2:
        return "advanced"
    return "intermediate"


def curate(plans, n: int, data: Path = DATA, max_examined: int = 4000):
    """Pick n plans deterministically, spread over size × rings (6 strata), round-robin.

    Plans are visited in a fixed pseudo-random order (sha1 of the id), so the pick is
    reproducible and unbiased by the dataset's own ordering.
    """
    splits = json.loads((data / "split.json").read_text())
    skip = set(splits.get("augmented", []))
    removed = data / "REMOVED.md"  # upstream takedowns, once they publish any
    if removed.is_file():
        skip |= {int(t) for t in removed.read_text().split() if t.isdigit()}
    by_id = {int(p["id"]): p for p in plans}
    order = sorted((i for i in by_id if i not in skip), key=lambda i: hashlib.sha1(str(i).encode()).hexdigest())
    quota = math.ceil(n / 6) + 1
    strata: dict[tuple[int, int], list] = {}
    reasons: dict[str, int] = {}
    for examined, pid in enumerate(order):
        if examined >= max_examined or (len(strata) == 6 and all(len(v) >= quota for v in strata.values())):
            break
        plan = by_id[pid]
        G = plan_to_graph(plan, data)
        ok, why = access_graph_ok(G)
        if not ok:
            reasons[why] = reasons.get(why, 0) + 1
            continue
        proj = to_project(plan, G, pid)
        acc = sum(1 for l in proj["links"] if l["kind"] == "access")
        r = _rings(len(proj["nodes"]), acc)
        if not 6 <= len(proj["nodes"]) <= 18:
            reasons["outside 6–18 spaces"] = reasons.get("outside 6–18 spaces", 0) + 1
            continue
        st = strata.setdefault(_stratum(len(proj["nodes"]), r), [])
        if len(st) < quota:
            st.append((pid, plan, G, proj, r))
    picked = []
    keys = sorted(strata)
    while len(picked) < n and any(strata[k] for k in keys):
        for k in keys:
            if strata[k] and len(picked) < n:
                picked.append(strata[k].pop(0))
    return picked, reasons, examined


def build(n: int = int(os.environ.get("RESPLAN_N", "10")), data: Path = DATA) -> list[dict]:
    check_inputs(data)
    plans = load_plans(data)
    picked, reasons, examined = curate(plans, n, data)
    out = SAMPLES / CATEGORY
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("resplan-*"):
        old.unlink()
    records = []
    for pid, plan, G, proj, r in picked:
        sid = f"resplan-{pid:05d}"
        png = out / f"{sid}.png"
        W, H = render(plan, G, png)
        assert (W, H) == tuple(proj.pop("_size"))
        title = proj.pop("_title")
        thumb = out / f"{sid}.thumb.png"
        make_thumbnail(png, proj, thumb)
        spaces = len(proj["nodes"])
        rec = write_sample(CATEGORY, {
            "id": sid,
            "title": title,
            "description": ("A tree: one route between any two spaces." if r == 0 else
                              f"{r} ring{'s' if r > 1 else ''}: more than one route between some spaces."),
            "source": SOURCE,
            "licence": LICENCE,
            "attribution": ATTRIBUTION,
            "images": [{"id": "plan", "path": f"{CATEGORY}/{png.name}", "width": W, "height": H}],
            "thumbnail": f"{CATEGORY}/{thumb.name}",
            "level": _level(spaces, r),
            "tags": ["flat", f"{sum(1 for x in proj['nodes'] if x['id'].startswith('Bed'))} bedrooms",
                     "tree" if r == 0 else "rings"],
            "rootHint": None,
        }, proj)
        records.append(rec)
    write_part(CATEGORY, records)
    _provenance(out, picked, reasons, examined)
    return records


def _provenance(out: Path, picked, reasons, examined) -> None:
    lines = [
        "# Everyday dwellings: provenance",
        "",
        "Built by `python/samples/resplan.py` from the ResPlan dataset (https://github.com/m-agour/ResPlan).",
        "",
        "## Inputs (SHA-256)",
        "",
        *[f"- `{k}`: `{v}`" for k, v in PINS.items()],
        "",
        "## Licence",
        "",
        "The repository's `LICENSE` grants the data (`ResPlan.pkl`, `split.json`, `croissant.json`) under",
        "**CC BY 4.0**, and states that no licence is asserted over the spatial arrangements themselves (facts).",
        "Note: the repository's `croissant.json` describes the separate Kaggle release (version 6) as",
        "CC BY-NC-SA 4.0. These samples are built from the GitHub files only.",
        "",
        "## Rules",
        "",
        "- Spaces: ResPlan's strict `plan_to_graph` rooms; living areas merged into one; positions at each",
        "  room's representative point. Labels: `Liv`, `Kit`, `Bed1`…, `Bath1`…, `Bal1`…, `Sto`, `St`.",
        "- Exterior `X`: placed outside the plan, beyond the front door.",
        "- Access links: `via_door`, `via_opening`, `direct`. A balcony with no door is reached through one",
        "  window (a glazed door): from the living room, else the kitchen, else a bedroom. All other",
        "  `via_window` links are visual links. `adjacency` is not used; `fallback` plans are skipped.",
        "- Curation: augmented plans and upstream removals excluded; plans visited in sha1(id) order;",
        "  kept if they have a front door, no fallback link, are connected by access and have 6–18 spaces;",
        "  then spread round-robin over size (≤8, 9–11, ≥12 spaces) × (tree, rings).",
        "",
        f"## This build: {len(picked)} samples from {examined} plans examined",
        "",
        *[f"- skipped {v}: {k}" for k, v in sorted(reasons.items())],
        "",
        "| Sample | Spaces | Access links | Rings |",
        "|---|---:|---:|---:|",
        *[f"| resplan-{pid:05d} | {len(p['nodes'])} | {sum(1 for l in p['links'] if l['kind'] == 'access')} | {r} |"
          for pid, _, _, p, r in picked],
        "",
    ]
    (out / "PROVENANCE.md").write_text("\n".join(lines), encoding="utf-8")
