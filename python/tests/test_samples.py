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
