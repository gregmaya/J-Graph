import json
import shutil

import pytest

from samples import common


def test_library_is_valid():
    assert common.check_library() == []


def test_casa_rio_frio_sample_matches_the_main_example():
    ex = json.loads((common.REPO / "examples" / "casa-rio-frio.jgraph.json").read_text(encoding="utf-8"))
    sm = json.loads((common.SAMPLES / "canon" / "casa-rio-frio.jgraph.json").read_text(encoding="utf-8"))
    for key in ("nodes", "links", "floors", "groups", "origins", "scenarios"):
        assert sm[key] == ex[key], key
    assert sm["images"] == []  # images live beside the project


@pytest.fixture
def library(tmp_path):
    shutil.copytree(common.SAMPLES, tmp_path / "samples")
    return tmp_path / "samples"


def _edit(path, fn):
    d = json.loads(path.read_text(encoding="utf-8"))
    fn(d)
    path.write_text(json.dumps(d), encoding="utf-8")


def test_check_catches_wrong_image_size(library):
    _edit(library / "index.json", lambda d: d["samples"][0]["images"][0].update(width=10))
    assert any("manifest says 10x" in p for p in common.check_library(library))


def test_check_catches_unknown_licence_and_missing_file(library):
    def bad(d):
        d["samples"][0]["licence"] = "All-rights-reserved"
        d["samples"][0]["thumbnail"] = "canon/nope.png"
    _edit(library / "index.json", bad)
    probs = common.check_library(library)
    assert any("licence" in p for p in probs) and any("missing file" in p for p in probs)


def test_check_catches_space_outside_its_image(library):
    _edit(library / "canon" / "casa-rio-frio.jgraph.json", lambda d: d["nodes"][1].update(x=5000))
    assert any("outside its image" in p for p in common.check_library(library))


def test_check_catches_stats_and_floor_image(library):
    def bad(d):
        d["floors"][0]["imageId"] = "ghost"
    _edit(library / "canon" / "casa-rio-frio.jgraph.json", bad)
    _edit(library / "index.json", lambda d: d["samples"][0]["stats"].update(spaces=3))
    probs = common.check_library(library)
    assert any("unknown image ghost" in p for p in probs) and any("stats" in p for p in probs)


def test_territory_border_rule():
    shapely = pytest.importorskip("shapely")
    from shapely.geometry import box

    from samples.territories import shared_border

    a, b = box(0, 0, 1, 1), box(1, 0, 2, 1)          # a whole side in common
    c = box(1, 1, 2, 2)                              # touches a only at a corner
    tiny = box(0.4, 1.0, 0.402, 1.002)               # a microstate on a's border
    assert shared_border(a, b, 0.01)
    assert not shared_border(a, c, 0.01)
    assert shared_border(a, tiny, 0.01)


def test_map_samples_have_bounds_and_projection():
    idx = json.loads((common.SAMPLES / "index.json").read_text(encoding="utf-8"))
    maps = [s for s in idx["samples"] if s["category"] == "territories"]
    assert maps and all(s["projection"] == "EPSG:3857" and s["bounds"] for s in maps)


def test_topojson_shared_arcs():
    pytest.importorskip("shapely")
    from samples.madrid import decode, shared_arc_links

    # three unit squares in a row, a | b | c, and d touching c only at a corner
    topo = {
        "type": "Topology",
        "transform": {"scale": [1, 1], "translate": [0, 0]},
        "arcs": [
            [[1, 0], [0, 1]],                      # 0: a|b border, (1,0)->(1,1)
            [[1, 1], [-1, 0], [0, -1], [1, 0]],    # 1: rest of a
            [[2, 0], [0, 1]],                      # 2: b|c border
            [[1, 0], [1, 0]],                      # 3: b bottom
            [[2, 1], [-1, 0]],                     # 4: b top
            [[2, 0], [1, 0], [0, 1], [-1, 0]],     # 5: rest of c
            [[3, 1], [1, 0], [0, 1], [-1, 0], [0, -1]],  # 6: d, touching c at (3,1) only
        ],
        "objects": {"x": {"type": "GeometryCollection", "geometries": [
            {"type": "Polygon", "arcs": [[0, 1]], "properties": {"id": "a"}},
            {"type": "Polygon", "arcs": [[3, 2, 4, ~0]], "properties": {"id": "b"}},
            {"type": "Polygon", "arcs": [[~2, 5]], "properties": {"id": "c"}},
            {"type": "Polygon", "arcs": [[6]], "properties": {"id": "d"}},
        ]}},
    }
    areas = {p["id"]: (g, arcs) for p, g, arcs in decode(topo)}
    assert abs(areas["a"][0].area - 1) < 1e-9 and abs(areas["b"][0].area - 1) < 1e-9
    assert shared_arc_links(areas) == [("a", "b"), ("b", "c")]  # d touches c at a corner only


def test_sea_links_join_islands_nearest_first():
    pytest.importorskip("shapely")
    from shapely.geometry import box

    from samples.territories import sea_links

    mainland = {"a": box(0, 0, 1, 1), "b": box(1, 0, 2, 1)}
    islands = {"near": box(2.2, 0, 2.4, 0.2), "far": box(5, 0, 5.2, 0.2), "pair1": box(0, 3, 0.2, 3.2),
               "pair2": box(0.2, 3, 0.4, 3.2)}
    regions = {**mainland, **islands}
    land = [("a", "b"), ("pair1", "pair2")]
    vis = sea_links(regions, land)
    assert len(vis) == 3                                   # four parts -> three crossings
    assert ("b", "near") in vis                            # nearest land
    assert ("far", "near") in vis                          # the far island hops via the near one
    assert any("pair" in a or "pair" in b for a, b in vis)  # the island pair is joined once


def test_denmark_labels_are_short_and_unique():
    pytest.importorskip("shapely")
    from samples.denmark import label

    assert label("Aarhus") == "AAR" and label("Ærø") == "AER" and label("Læsø") == "LAE"
    assert label("Copenhagen") == "KBH" and label("Høje-Taastrup") == "HTA"
    names = ["Fredensborg", "Fredericia", "Frederiksberg", "Frederikshavn", "Frederikssund", "Vejen", "Vejle"]
    assert len({label(n) for n in names}) == len(names)


def test_denmark_sample_crossings():
    s = json.loads((common.SAMPLES / "territories" / "denmark-municipalities.jgraph.json").read_text("utf-8"))
    assert len(s["nodes"]) == 98 and s["origins"] == ["KBH"]
    vis = {(l["a"], l["b"]) for l in s["links"] if l["kind"] == "visual"}
    acc = {(l["a"], l["b"]) for l in s["links"] if l["kind"] == "access"}
    assert ("FCA", "MID") in vis and ("FCA", "MID") not in acc   # the Little Belt is water
    assert ("STR", "THI") in acc                                  # Thyholm joins Thy by land
    assert len(s["groups"]) == 5


def _snap(rows):
    """A tiny Wikidata-like snapshot: (station, name, lines, [(adjacent, line)], closed, opened)."""
    out = []
    for i, (st, name, lines, adj, *rest) in enumerate(rows):
        closed = rest[0] if rest else False
        opened = rest[1] if len(rest) > 1 else None
        base = {"st": {"value": f"http://www.wikidata.org/entity/{st}"}, "stLabel": {"value": name},
                "coord": {"value": f"Point({i * 0.01} 40.0)"}}
        if closed:
            base["closed"] = {"value": "1990-01-01T00:00:00Z"}
        if opened:
            base["opened"] = {"value": opened}
        for line in lines:
            out.append({**base, "line": {"value": f"http://www.wikidata.org/entity/{line}"}})
        for a, line in adj:
            row = {**base, "adj": {"value": f"http://www.wikidata.org/entity/{a}"}}
            if line:
                row["adjLine"] = {"value": f"http://www.wikidata.org/entity/{line}"}
            out.append(row)
    return {"stations": out, "lines": []}


def test_metro_network_rules():
    from samples.metros import network

    snap = _snap([
        ("A", "Alpha tube station", ["L1"], [("B", "L1"), ("R", "RAIL")]),
        ("B", "Beta", ["L1", "L2"], [("A", None), ("C", "L2"), ("G", "L1")]),
        ("C", "Gamma", ["L2"], [("B", "L2"), ("F", "L2")]),
        ("R", "Rail only", ["RAIL"], [("A", "RAIL")]),            # national rail: not a listed line
        ("G", "Ghost", ["L1"], [("B", "L1")], True),               # closed
        ("E", "Etoile", ["L2"], [("C", "L2")], True),              # closure date, but open (listed)
        ("F", "Future", ["L2"], [("C", "L2")], False, "2030-01-01T00:00:00Z"),
    ])
    snap["stations"].append({"st": {"value": "http://www.wikidata.org/entity/C"}, "stLabel": {"value": "Gamma"},
                             "coord": {"value": "Point(0.02 40.0)"},
                             "adj": {"value": "http://www.wikidata.org/entity/E"},
                             "adjLine": {"value": "http://www.wikidata.org/entity/L2"}})
    net = network(snap, {"L1": "1", "L2": "2"}, reopened=("E",), today="2026-12-05")
    assert set(net["stations"]) == {"A", "B", "C", "E"}
    assert net["stations"]["A"]["name"] == "Alpha"
    assert set(net["links"]) == {("A", "B"), ("B", "C"), ("C", "E")}
    assert net["links"][("A", "B")] == {"L1"}      # no qualifier: the line both serve
    assert net["report"]["closed"] == ["Ghost"] and net["report"]["not_yet_open"] == ["Future"]


def test_metro_short_labels_are_unique():
    from samples.metros import short_labels

    names = {str(i): n for i, n in enumerate(["Sol", "Sevilla", "Santo Domingo", "San Bernardo", "Santiago Bernabéu",
                                              "Plaza de España", "Plaza de Castilla", "Ópera", "Opañel", "Oporto"])}
    labels = short_labels(names)
    assert len(set(labels.values())) == len(names)
    assert all(2 <= len(l) <= 4 and l.isalnum() and l.isupper() for l in labels.values())
    assert labels["0"] == "SOL" and labels["7"] == "OPE"


def test_every_category_features_a_sample_and_relational_samples_have_no_background():
    index = json.loads((common.SAMPLES / "index.json").read_text("utf-8"))
    ids = {s["id"] for s in index["samples"]}
    assert all(c.get("featured") in ids for c in index["categories"])
    rel = [s for s in index["samples"] if s["category"] == "relational"]
    assert {s["id"] for s in rel} == {"florentine-families", "karate-club", "les-miserables"}
    for s in rel:
        assert s["images"] == []
        p = json.loads((common.SAMPLES / s["project"]).read_text("utf-8"))
        assert all(f["imageId"] is None for f in p["floors"])
        assert all(n.get("name") for n in p["nodes"])
    flor = json.loads((common.SAMPLES / "relational" / "florentine-families.jgraph.json").read_text("utf-8"))
    assert [sc["origins"] for sc in flor["scenarios"]] == [["MED"], ["STR"]]
