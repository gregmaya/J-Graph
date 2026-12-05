import json
import math
from pathlib import Path

import pytest

import jgraph

FIXTURES = sorted((Path(__file__).resolve().parents[2] / "fixtures").glob("*.json"))


def close(actual, expected):
    if expected is None:
        assert actual is None
    elif expected == "inf":
        assert math.isinf(actual)
    else:
        assert actual == pytest.approx(expected, abs=1e-6)


@pytest.mark.parametrize("path", FIXTURES, ids=lambda p: p.stem)
def test_fixture(path):
    fx = json.loads(path.read_text(encoding="utf-8"))
    p = jgraph.loads(path.read_text(encoding="utf-8"))
    table = jgraph.measures(p)
    vis = jgraph.visibility(p)
    for n, e in fx["expected"]["nodes"].items():
        m = table[n]
        assert m["component_size"] == e["component_size"]
        assert m["depth"] == e["depth"], n
        assert m["td"] == e["td"], n
        for key in ("md", "ra", "rra", "integration"):
            close(m[key], e[key])
        assert m["type"] == e["type"], n
        assert vis[n]["count"] == e["visibility"], n
        assert vis[n]["view_outside"] == e["view_outside"], n
    s = jgraph.summary(p, table, vis)
    e = fx["expected"]["summary"]
    for key in ("spaces", "access_links", "visual_links", "max_depth", "types",
                "visual_relations", "spaces_with_view_outside"):
        assert s[key] == e[key], key
    close(s["mean_md"], e["mean_md"])
    close(s["mean_integration"], e["mean_integration"])
    if "expected_count_self" in fx:
        v2 = jgraph.visibility(p, count_self=True)
        assert {n: v["count"] for n, v in v2.items()} == fx["expected_count_self"]


def test_casa_rio_frio_types():
    p = jgraph.load(Path(__file__).resolve().parents[2] / "fixtures" / "casa-rio-frio.json")
    t = jgraph.measures(p)
    assert sorted(n for n, m in t.items() if m["type"] == "C") == ["A", "G", "I", "J", "R"]


def test_mean_depth_divides_by_k_minus_one():
    p = jgraph.loads(json.dumps({"format": 1, "nodes": [{"id": i} for i in "abc"],
                                 "links": [{"a": "a", "b": "b"}, {"a": "b", "b": "c"}]}))
    assert jgraph.measures(p)["a"]["md"] == 1.5


def test_draw_runs():
    import matplotlib
    matplotlib.use("Agg")
    p = jgraph.load(Path(__file__).resolve().parents[2] / "fixtures" / "two-rings-chain.json")
    jgraph.draw(p)
    jgraph.draw(p, color_by="depth")
