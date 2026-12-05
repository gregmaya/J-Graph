"""ResPlan adapter rules, on a tiny hand-made plan (no ResPlan download needed)."""
import pytest

shapely = pytest.importorskip("shapely")
nx = pytest.importorskip("networkx")
from shapely.geometry import Polygon, box  # noqa: E402

from samples import resplan  # noqa: E402


def tiny():
    """   balcony (y 8-10) over living (0-6) | bed (6-10); bath below bed; door at the bottom.

    Coordinates have y pointing up, as in ResPlan.
    """
    living = box(0, 0, 6, 8)
    bed = box(6, 4, 10, 8)
    bath = box(6, 0, 10, 4)
    balcony = box(0, 8, 10, 10)
    front = box(2, -0.2, 3, 0.2)
    plan = {
        "id": 7,
        "inner": box(0, 0, 10, 8),
        "wall": box(0, 0, 10, 8).exterior.buffer(0.1),
        "door": None, "window": None, "front_door": front, "balcony": balcony,
        "area": 80.0,
    }
    G = nx.Graph()
    for nid, t, g in [("living_0", "living", living), ("bedroom_0", "bedroom", bed),
                      ("bathroom_0", "bathroom", bath), ("balcony_0", "balcony", balcony),
                      ("front_door_0", "front_door", front)]:
        G.add_node(nid, type=t, geometry=g)
    G.add_edge("front_door_0", "living_0", type="direct")
    G.add_edge("living_0", "bedroom_0", type="via_door")
    G.add_edge("bedroom_0", "bathroom_0", type="via_opening")
    G.add_edge("living_0", "bathroom_0", type="adjacency")      # shares a wall only: not access
    G.add_edge("balcony_0", "bedroom_0", type="via_window")     # windows onto the balcony...
    G.add_edge("balcony_0", "living_0", type="via_window")      # ...the living room's is its door
    return plan, G


def test_edge_rules():
    plan, G = tiny()
    p = resplan.to_project(plan, G, 7)
    kinds = {(min(l["a"], l["b"]), max(l["a"], l["b"])): l["kind"] for l in p["links"]}
    assert kinds[("Liv", "X")] == "access"           # direct: front door -> exterior
    assert kinds[("Bed", "Liv")] == "access"         # via_door
    assert kinds[("Bath", "Bed")] == "access"        # via_opening
    assert ("Bath", "Liv") not in kinds              # adjacency is never used
    assert kinds[("Bal", "Liv")] == "access"         # the balcony's glazed door, from the living room
    assert kinds[("Bal", "Bed")] == "visual"         # its other window is only a view


def test_balcony_with_a_real_door_keeps_windows_visual():
    plan, G = tiny()
    G.add_edge("balcony_0", "bedroom_0", type="via_door")  # replaces the window edge
    p = resplan.to_project(plan, G, 7)
    kinds = {(min(l["a"], l["b"]), max(l["a"], l["b"])): l["kind"] for l in p["links"]}
    assert kinds[("Bal", "Bed")] == "access" and kinds[("Bal", "Liv")] == "visual"


def test_exterior_outside_and_everything_inside_the_image():
    plan, G = tiny()
    p = resplan.to_project(plan, G, 7)
    W, H = p["_size"]
    x = next(n for n in p["nodes"] if n.get("exterior"))
    liv = next(n for n in p["nodes"] if n["id"] == "Liv")
    assert x["y"] > liv["y"]                         # y flipped: the door is at the bottom of the image
    for n in p["nodes"]:
        assert 0 <= n["x"] <= W and 0 <= n["y"] <= H
    assert p["name"] == "One-bedroom flat (ResPlan 7)"
    assert {g["id"] for g in p["groups"]} == {"g-day", "g-bed", "g-wet", "g-out"}


def test_curation_gate():
    plan, G = tiny()
    assert resplan.access_graph_ok(G) == (True, "")
    G2 = G.copy()
    G2.add_edge("bathroom_0", "balcony_0", type="fallback")
    assert resplan.access_graph_ok(G2) == (False, "needed a fallback link")
    G3 = G.copy()
    G3.remove_node("front_door_0")
    assert resplan.access_graph_ok(G3) == (False, "no front door")


def test_render_matches_layout(tmp_path):
    pytest.importorskip("PIL")
    plan, G = tiny()
    out = tmp_path / "p.png"
    assert resplan.render(plan, G, out) == tuple(resplan.to_project(plan, G, 7)["_size"])


def test_pickle_loader_refuses_anything_but_geometry(tmp_path):
    import os
    import pickle

    class Evil:
        def __reduce__(self):
            return (os.system, ("echo pwned",))

    bad = tmp_path / "ResPlan.pkl"
    bad.write_bytes(pickle.dumps([Evil()]))
    with pytest.raises(pickle.UnpicklingError, match="refused"):
        resplan.load_plans(tmp_path)
