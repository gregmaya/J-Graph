"""Metro networks from Wikidata: stations as spaces, and lines as spaces.

Two readings of one network:

- **Stations**: each station is a space; consecutive stations (Wikidata "adjacent station",
  P197, on one of the network's lines) are linked. Depth = stops from the root station.
- **Lines**: each line is a space; two lines are linked where they share a station.
  Depth = changes from the lines serving the root station (its lines are the origins).

Source: Wikidata (CC0), read through its entity API: a walk from the root station along "adjacent
station" links. Each city is saved as a snapshot in ``data/metros/``
(or ``METROS_DIR``) and pinned by SHA-256, so a build is repeatable; ``fetch()`` (or
``python -m samples fetch metros``) takes a new snapshot, and the pin must then be reviewed.

The lines of each network are listed below by hand (Wikidata ids), so that national-rail lines
that share stations (London), lines not yet open (Paris 15–18) and light rail (Madrid) stay out.
"""
from __future__ import annotations

import hashlib
from datetime import date
import json
import math
import os
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

from .common import REPO, SAMPLES, make_thumbnail, write_part, write_sample
from .territories import Frame

CATEGORY = "transport"
DATA = Path(os.environ.get("METROS_DIR", REPO / "data" / "metros"))
SOURCE = {"name": "Wikidata", "url": "https://www.wikidata.org/"}
LICENCE = "CC0-1.0"
USER_AGENT = "J-Graph-sample-builder/0.1 (open-source teaching tool)"

# network id, label language, root station (name), lines: Wikidata id -> short label
CITIES = {
    "glasgow": {
        "title": "Glasgow Subway", "network": "Q506290", "lang": "en", "root": "Buchanan Street", "root_id": "Q3269428",
        "lines": {"Q106328343": "SUB"}, "level": "beginner",
    },
    "mexico": {
        "title": "Mexico City Metro", "network": "Q735042", "lang": "es", "root": "Zócalo", "root_id": "Q3356920",
        "lines": {"Q2295084": "1", "Q1152993": "2", "Q945935": "3", "Q2837181": "4", "Q1152238": "5",
                  "Q3238990": "6", "Q929645": "7", "Q1149545": "8", "Q3239046": "9", "Q3239049": "A",
                  "Q3239062": "B", "Q5985548": "12"},
    },
    "madrid": {
        "title": "Madrid Metro", "network": "Q191987", "lang": "es", "root": "Sol", "root_id": "Q1766008",
        "open_despite_closure_date": ["Q19950924"],  # Chamartín (a closure date from its 1998 rebuild)
        "lines": {"Q1826675": "1", "Q1826679": "2", "Q1826673": "3", "Q1826677": "4", "Q1568028": "5",
                  "Q514227": "6", "Q1826683": "7", "Q1475527": "8", "Q1759707": "9", "Q1760090": "10",
                  "Q608251": "11", "Q1558864": "12", "Q1496137": "R"},
    },
    "london": {
        "title": "London Underground", "network": "Q20075",
        "lang": "en", "root": "Oxford Circus", "root_id": "Q678791",
        "open_despite_closure_date": ["Q795322"],  # Charing Cross (its old Jubilee platforms closed)
        "lines": {"Q19892": "BAK", "Q205355": "CEN", "Q210321": "CIR", "Q211265": "DIS", "Q211270": "HC",
                  "Q961290": "JUB", "Q19891": "MET", "Q214793": "NOR", "Q207689": "PIC", "Q203030": "VIC",
                  "Q207699": "WC"},
    },
    "paris": {
        "title": "Paris Métro", "network": "Q50716",
        "lang": "fr", "root": "Châtelet", "root_id": "Q601484",
        "open_despite_closure_date": ["Q800624", "Q614049"],  # Charles de Gaulle–Étoile, Gare de Lyon
        "lines": {"Q13224": "1", "Q50718": "2", "Q50741": "3", "Q50742": "3b", "Q50743": "4", "Q50745": "5",
                  "Q50746": "6", "Q50748": "7", "Q50749": "7b", "Q50751": "8", "Q50753": "9", "Q50754": "10",
                  "Q50756": "11", "Q50757": "12", "Q50759": "13", "Q50761": "14"},
    },
}

# snapshots (data/metros/<city>.json), reviewed before pinning; only pinned cities are built
PINS: dict[str, str] = {
    "glasgow": "acbc8fc7c99751d4ab2a4db381c04893af636f634df48942a868f4cca7a017b2",
    "mexico": "5641051949d75ce36b84695db892e4685e3dcce2542701de398f9e3ad447c247",
    "madrid": "efb49800589598edf851cfd46773953e00746d33383fe28c5c04d6a5eeae0d70",
    "london": "750afff59a2e3d20f8ce3cfb49c1dc434f46639c4e82090dc470743a71b50a78",
    "paris": "80958f6d4b16ab241a3f01228934ed8b921f9ad4a7faf603718d19e7a1c97334",
}

API = "https://www.wikidata.org/w/api.php"


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _get(ids: list[str], tries: int = 6) -> dict:
    """Wikidata entities (claims and labels), politely: a pause between requests, backing off on 429."""
    import time
    import urllib.error

    url = API + "?" + urllib.parse.urlencode({"action": "wbgetentities", "ids": "|".join(ids),
                                              "props": "claims|labels", "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    wait = float(os.environ.get("WIKIDATA_PAUSE", "2"))
    for i in range(tries):
        time.sleep(wait)
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read().decode("utf-8"))["entities"]
        except urllib.error.HTTPError as e:
            if e.code != 429 or i == tries - 1:
                raise
            wait = max(wait * 3, float(e.headers.get("Retry-After") or 0))
    raise RuntimeError("unreachable")


def _claims(ent: dict, prop: str) -> list[dict]:
    """Current statements: not deprecated, and without an end time (P582)."""
    return [c for c in ent.get("claims", {}).get(prop, [])
            if c.get("rank") != "deprecated" and "P582" not in c.get("qualifiers", {})
            and c["mainsnak"].get("snaktype") == "value"]


def _item(c: dict) -> str:
    return c["mainsnak"]["datavalue"]["value"]["id"]


def _label(ent: dict, lang: str) -> str:
    labels = ent.get("labels", {})
    for l in (lang, "en", "mul"):
        if l in labels:
            return labels[l]["value"]
    return ent["id"]


def _rows(ent: dict, lang: str) -> list[dict]:
    """One entity as rows shaped like a SPARQL result (what ``network()`` reads)."""
    e = "http://www.wikidata.org/entity/"
    base = {"st": {"value": e + ent["id"]}, "stLabel": {"value": _label(ent, lang)}}
    coords = _claims(ent, "P625")
    if coords:
        v = coords[0]["mainsnak"]["datavalue"]["value"]
        base["coord"] = {"value": f"Point({v['longitude']} {v['latitude']})"}
    closed = _claims(ent, "P576") + _claims(ent, "P3999")
    if closed:
        base["closed"] = {"value": closed[0]["mainsnak"]["datavalue"]["value"]["time"].lstrip("+")}
    opened = _claims(ent, "P1619")
    if opened:
        base["opened"] = {"value": max(c["mainsnak"]["datavalue"]["value"]["time"].lstrip("+") for c in opened)}
    rows = [dict(base)]
    for c in _claims(ent, "P81"):
        rows.append({**base, "line": {"value": e + _item(c)}})
    for c in _claims(ent, "P197"):
        row = {**base, "adj": {"value": e + _item(c)}}
        q = c.get("qualifiers", {}).get("P81", [])
        if q and q[0].get("snaktype") == "value":
            row["adjLine"] = {"value": e + q[0]["datavalue"]["value"]["id"]}
        rows.append(row)
    return rows


def _walk(c: dict) -> list[dict]:
    """Every station reachable from the root along "adjacent station" (P197), batch by batch.

    A station is followed only if it serves one of the network's listed lines, so the walk stays
    on the network (it never wanders onto national rail).
    """
    lines = set(c["lines"])
    todo, seen, ents = [c["root_id"]], set(), {}
    while todo:
        batch = [q for q in dict.fromkeys(todo) if q not in seen][:50]
        todo = [q for q in todo if q not in batch]
        if not batch:
            continue
        seen.update(batch)
        for q, ent in _get(batch).items():
            if "missing" in ent or not ({_item(x) for x in _claims(ent, "P81")} & lines):
                continue
            ents[q] = ent
            todo += [_item(x) for x in _claims(ent, "P197") if _item(x) not in seen]
    return [r for q in sorted(ents) for r in _rows(ents[q], c["lang"])]


def fetch(data: Path = DATA, cities=None) -> dict[str, str]:
    """Take a new snapshot of each city; returns the new SHA-256s (review, then update PINS)."""
    data.mkdir(parents=True, exist_ok=True)
    shas = {}
    for city in cities or CITIES:
        c = CITIES[city]
        ents = _get(list(c["lines"]))
        lines = []
        for q, ent in sorted(ents.items()):
            row = {"line": {"value": "http://www.wikidata.org/entity/" + q}, "lineLabel": {"value": _label(ent, c["lang"])}}
            col = _claims(ent, "P465")
            if col:
                row["colour"] = {"value": col[0]["mainsnak"]["datavalue"]["value"]}
            lines.append(row)
        snap = {"city": city, "network": c["network"], "date": date.today().isoformat(),
                "method": "wbgetentities walk from the root station", "stations": _walk(c), "lines": lines}
        p = data / f"{city}.json"
        p.write_text(json.dumps(snap, ensure_ascii=False, sort_keys=True), encoding="utf-8")
        shas[city] = _sha256(p)
        print(city, shas[city], flush=True)
    return shas


def check_inputs(data: Path = DATA) -> None:
    for city in PINS:
        p = data / f"{city}.json"
        if not p.is_file():
            raise SystemExit(f"missing {p}: run `python -m samples fetch metros`")
        if city in PINS and _sha256(p) != PINS[city]:
            raise SystemExit(f"{p} has changed (sha256 {_sha256(p)}); review it before updating the pin")


# --- reading a snapshot ----------------------------------------------------------------------

def _qid(uri: str) -> str:
    return uri.rsplit("/", 1)[1]


SUFFIXES = (" tube station", " subway station", " railway station", " metro station", " station")


def _clean(name: str) -> str:
    """Drop "tube station" and the like from a label."""
    for suf in SUFFIXES:
        if name.lower().endswith(suf):
            return name[: -len(suf)].strip()
    return name.strip()


def _point(wkt: str) -> tuple[float, float]:
    lon, lat = wkt[wkt.index("(") + 1:wkt.index(")")].split()
    return float(lon), float(lat)


def network(snap: dict, lines: dict, reopened=(), today: str | None = None) -> dict:
    """Stations on the listed lines, links along those lines, and a coverage report."""
    st: dict[str, dict] = {}
    for b in snap["stations"]:
        s_id = _qid(b["st"]["value"])
        s = st.setdefault(s_id, {"lines": set(), "adj": set(), "coord": None, "closed": False, "future": False})
        s["name"] = _clean(b["stLabel"]["value"])
        if "coord" in b:
            s["coord"] = _point(b["coord"]["value"])
        if "closed" in b and s_id not in reopened:
            s["closed"] = True
        if "opened" in b and b["opened"]["value"][:10] > today:
            s["future"] = True
        if "line" in b:
            s["lines"].add(_qid(b["line"]["value"]))
        if "adj" in b:
            s["adj"].add((_qid(b["adj"]["value"]), _qid(b["adjLine"]["value"]) if "adjLine" in b else None))
    report = {"closed": sorted(v["name"] for v in st.values() if v["closed"] and v["lines"] & set(lines)),
              "not_yet_open": sorted(v["name"] for v in st.values() if v["future"] and v["lines"] & set(lines))}
    keep = {k: v for k, v in st.items() if not v["closed"] and not v["future"] and v["lines"] & set(lines)}
    report["no_coordinates"] = sorted(v["name"] for v in keep.values() if v["coord"] is None)
    keep = {k: v for k, v in keep.items() if v["coord"] is not None}
    for v in keep.values():
        v["lines"] &= set(lines)
    links: dict[tuple, set] = {}
    one_way = 0
    for a, v in keep.items():
        for b, line in v["adj"]:
            if b not in keep or a == b:
                continue
            shared = v["lines"] & keep[b]["lines"]
            on = {line} & shared if line else shared  # the qualifier's line, or the lines both serve
            if not on:
                continue
            if not any(x == a for x, _ in keep[b]["adj"]):
                one_way += 1
            links.setdefault(tuple(sorted((a, b))), set()).update(on)
    report["one_way_links"] = one_way
    import networkx as nx

    G = nx.Graph()
    G.add_nodes_from(keep)
    G.add_edges_from(links)
    parts = sorted(nx.connected_components(G), key=len, reverse=True)
    report["left_out"] = sorted(keep[k]["name"] for part in parts[1:] for k in part)
    main = parts[0]
    stations = {k: v for k, v in keep.items() if k in main}
    links = {e: ls for e, ls in links.items() if e[0] in main}
    return {"stations": stations, "links": links, "report": report}


# --- labels -----------------------------------------------------------------------------------

def _fold(s: str) -> str:
    s = s.upper().replace("Æ", "AE").replace("Ø", "O").replace("&", " ")
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return "".join(ch if ch.isalnum() else " " for ch in s)


STOP = {"DE", "DEL", "LA", "LAS", "LOS", "EL", "DU", "DES", "LE", "LES", "ET", "Y", "THE", "AND", "STREET", "ROAD",
        "STATION", "ESTACION", "GARE", "SAINT", "SAINTE", "ST", "STE", "PORTE", "AVENIDA", "AV", "PLAZA"}


def short_labels(names: dict[str, str]) -> dict[str, str]:
    """Three-letter (or so) labels, unique within the network, in a fixed order (by id)."""
    out, used = {}, set()
    for k in sorted(names, key=lambda k: (names[k], k)):
        words = _fold(names[k]).split()
        core = [w for w in words if w not in STOP] or words or ["X"]
        joined = "".join(core)
        cands = [joined[:3]]
        if len(core) > 1:
            cands += [core[0][:2] + core[1][:1], core[0][:1] + core[1][:2], "".join(w[0] for w in core[:3])]
        cands += [joined[:2] + c for c in joined[2:]] + [joined[:1] + c for c in joined[1:]]
        label = next((c for c in cands if len(c) >= 2 and c not in used), None)
        i = 2
        while label is None:
            if f"{joined[:2]}{i}" not in used:
                label = f"{joined[:2]}{i}"
            i += 1
        used.add(label)
        out[k] = label
    return out


# --- drawing ----------------------------------------------------------------------------------

def _frame(stations: dict) -> Frame:
    lons = [v["coord"][0] for v in stations.values()]
    lats = [v["coord"][1] for v in stations.values()]
    dx = (max(lons) - min(lons)) * 0.04 + 0.002
    dy = (max(lats) - min(lats)) * 0.04 + 0.002
    return Frame(min(lons) - dx, min(lats) - dy, max(lons) + dx, max(lats) + dy, target=1400)


def _render(frame: Frame, net: dict, colours: dict, out: Path) -> tuple[int, int]:
    """Our own drawing: the lines in their colours, faded, with small station dots."""
    from PIL import Image, ImageDraw

    W, H = frame.size
    im = Image.new("RGB", (W, H), (248, 248, 246))
    d = ImageDraw.Draw(im)

    def fade(hex_: str, t: float = 0.45):
        r, g, b = (int(hex_[i:i + 2], 16) for i in (1, 3, 5))
        return tuple(round(c * t + 255 * (1 - t)) for c in (r, g, b))

    for (a, b), ls in sorted(net["links"].items()):
        pa, pb = frame.px(*net["stations"][a]["coord"]), frame.px(*net["stations"][b]["coord"])
        for i, line in enumerate(sorted(ls)):
            off = (i - (len(ls) - 1) / 2) * 3
            dx, dy = pb[0] - pa[0], pb[1] - pa[1]
            n = math.hypot(dx, dy) or 1
            ox, oy = -dy / n * off, dx / n * off
            d.line([(pa[0] + ox, pa[1] + oy), (pb[0] + ox, pb[1] + oy)], fill=fade(colours[line]), width=4)
    for v in net["stations"].values():
        x, y = frame.px(*v["coord"])
        d.ellipse([x - 2.5, y - 2.5, x + 2.5, y + 2.5], fill=(255, 255, 255), outline=(150, 150, 150))
    im.save(out, optimize=True)
    return W, H


def _project(name, nodes, links, groups, origins, colour_by="group"):
    return {
        "format": 1, "name": name, "plan": None, "images": [],
        "floors": [{"id": "f1", "name": "Map", "imageId": "map", "crop": None}],
        "nodes": nodes,
        "links": sorted(({"a": a, "b": b, "kind": "access"} for a, b in links), key=lambda l: (l["a"], l["b"])),
        "groups": groups, "origins": origins,
        "settings": {"visualLayer": False, "countSelf": False, "colourBy": colour_by,
                     "planOpacity": 0.9, "planVisible": True},
    }


# --- build ------------------------------------------------------------------------------------

def build_city(city: str, snap: dict, out: Path) -> tuple[list[dict], list[str]]:
    c = CITIES[city]
    net = network(snap, c["lines"], c.get("open_despite_closure_date", ()), snap.get("date") or date.today().isoformat())
    stations, links = net["stations"], net["links"]
    colours = {q: "#777777" for q in c["lines"]}  # a line Wikidata gives no colour is drawn grey
    lnames = {q: f"Line {label}" for q, label in c["lines"].items()}
    for b in snap["lines"]:
        q = _qid(b["line"]["value"])
        lnames[q] = b["lineLabel"]["value"]
        colours[q] = "#" + b["colour"]["value"].upper() if "colour" in b else "#777777"
    used_lines = sorted({l for ls in links.values() for l in ls}, key=lambda q: list(c["lines"]).index(q))
    frame = _frame(stations)
    png = out / f"metro-{city}.png"
    W, H = _render(frame, net, colours, png)
    image = [{"id": "map", "path": f"{CATEGORY}/{png.name}", "width": W, "height": H}]
    attribution = f"Network: Wikidata (CC0), snapshot of {snap.get('date', 'unknown date')}. Drawn for J-Graph."
    root = c["root_id"]
    records, notes = [], []
    rep = net["report"]

    def save(sid, title, description, level, project, tags):
        thumb = out / f"{sid}.thumb.png"
        make_thumbnail(png, project, thumb)
        records.append(write_sample(CATEGORY, {
            "id": sid, "title": title, "description": description, "source": SOURCE, "licence": LICENCE,
            "attribution": attribution, "images": image, "bounds": frame.bounds, "projection": "EPSG:3857",
            "thumbnail": f"{CATEGORY}/{thumb.name}", "level": level, "tags": tags, "rootHint": None,
        }, project))
        notes.append(f"- `{sid}`: {len(project['nodes'])} spaces, {len(project['links'])} links.")

    # stations: grouped by line, interchanges in their own group
    labels = short_labels({k: v["name"] for k, v in stations.items()})
    gid = {q: f"l{c['lines'][q]}" for q in used_lines}
    groups = [{"id": gid[q], "name": f"Line {c['lines'][q]}" if len(c["lines"][q]) < 3 else lnames[q],
               "color": colours[q]} for q in used_lines]
    multi = any(len(v["lines"]) > 1 for v in stations.values())
    if multi:
        groups.append({"id": "x", "name": "Interchange", "color": "#222222"})
    nodes = []
    for k in sorted(stations, key=lambda k: labels[k]):
        v = stations[k]
        x, y = frame.px(*v["coord"])
        ls = [q for q in used_lines if q in v["lines"]]
        nodes.append({"id": labels[k], "label": labels[k], "name": v["name"], "x": x, "y": y, "floor": "f1",
                      "group": "x" if len(ls) > 1 else (gid[ls[0]] if ls else None)})
    proj = _project(f"{c['title']}: stations", nodes, [(labels[a], labels[b]) for a, b in links], groups,
                    [labels[root]])
    n_int = sum(1 for v in stations.values() if len(v["lines"]) > 1)
    level = c.get("level", "advanced")
    save(f"metro-{city}-stations", f"{c['title']}: stations",
         f"{len(stations)} stations, linked to the next station along each line; depth = stops from "
         f"{stations[root]['name']} ({labels[root]}, the root). Coloured by line"
         + (f"; the {n_int} interchanges in black" if multi else "")
         + ". Labels are short codes; hover a space, or see the table, for the station's name.",
         level, proj, ["transport", "metro", city, "stations"])

    # lines: linked where they share a station; origins = the lines at the root station
    if len(used_lines) > 1:
        at = {q: [k for k, v in stations.items() if q in v["lines"]] for q in used_lines}
        lnodes, taken = [], set()
        cx, cy = frame.px(*stations[root]["coord"])
        for q in used_lines:
            # the line's station farthest from the centre (usually a terminus), as on a map's line labels;
            # a station already used by another line is skipped
            far = sorted(at[q], key=lambda k: -math.dist(frame.px(*stations[k]["coord"]), (cx, cy)))
            k = next((k for k in far if k not in taken), far[0])
            taken.add(k)
            x, y = frame.px(*stations[k]["coord"])
            lnodes.append({"id": c["lines"][q], "label": c["lines"][q], "name": lnames[q], "x": x, "y": y,
                           "floor": "f1", "group": gid[q]})
        llinks = sorted({tuple(sorted((c["lines"][p], c["lines"][q])))
                         for v in stations.values() for p in v["lines"] for q in v["lines"] if p < q})
        lgroups = [{"id": gid[q], "name": g["name"], "color": colours[q]} for q, g in zip(used_lines, groups)]
        lorig = [c["lines"][q] for q in used_lines if q in stations[root]["lines"]]
        proj = _project(f"{c['title']}: lines", lnodes, llinks, lgroups, lorig)
        save(f"metro-{city}-lines", f"{c['title']}: lines and changes",
             f"The {len(used_lines)} lines as spaces, linked where they share a station; depth = number of changes "
             f"from the lines at {stations[root]['name']} (the origins). Each line sits at its station farthest from "
             "the centre, usually a terminus. A topological reading, like axial lines for streets.",
             "intermediate", proj, ["transport", "metro", city, "lines"])

    notes.append(f"  - Coverage: closed stations skipped: {', '.join(rep['closed']) or 'none'}; "
                 f"not yet open, skipped: {', '.join(rep['not_yet_open']) or 'none'}; "
                 f"{len(rep['no_coordinates'])} without coordinates ({', '.join(rep['no_coordinates']) or 'none'}); "
                 f"{rep['one_way_links']} adjacencies recorded one way only (kept); "
                 f"not connected to the network, left out: {', '.join(rep['left_out']) or 'none'}.")
    return records, notes


def build(data: Path = DATA) -> list[dict]:
    check_inputs(data)
    out = SAMPLES / CATEGORY
    out.mkdir(parents=True, exist_ok=True)
    records, notes = [], []
    for city in [c for c in CITIES if c in PINS]:  # only reviewed, pinned snapshots are built
        snap = json.loads((data / f"{city}.json").read_text("utf-8"))
        r, n = build_city(city, snap, out)
        records += r
        notes += [f"### {CITIES[city]['title']}", "", *n, ""]
    write_part(CATEGORY, records, adapter="metros")
    (out / "PROVENANCE.metros.md").write_text("\n".join([
        "# Metro networks: provenance", "",
        "Built by `python/samples/metros.py` from Wikidata (CC0), one snapshot per city, read through the",
        "entity API: a walk from the root station along adjacent-station (P197) links, following only stations",
        "on a listed line. Statements with an end time (P582) or deprecated rank are ignored.", "",
        "## Inputs (SHA-256)", "", *[f"- `{k}.json`: `{v}`" for k, v in PINS.items()], "",
        "## Rules", "",
        "- Lines: listed by hand per network (`CITIES` in the script); national rail, light rail and lines",
        "  not yet open stay out.",
        "- Stations: on at least one listed line, not closed, with coordinates; only the connected network.",
        "- Station links: Wikidata's adjacent station (P197), along a listed line (its qualifier, or a line",
        "  both stations serve). A link recorded in one direction only is kept.",
        "- Line links: two lines are linked when a station serves both.",
        "- Positions: stations at their coordinates (Web Mercator); a line at its station farthest from the",
        "  root station (usually a terminus). Background: our own drawing of the lines in their Wikidata colours (P465).", "",
        "## This build", "", *notes,
    ]), encoding="utf-8")
    return records
