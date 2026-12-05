"""Generate expected values for the shared cross-check fixtures.

This script is deliberately independent of both the TypeScript graph module
and the `jgraph` Python module: it uses NetworkX primitives directly
(shortest_path_length, connected_components, bridges). Run it only when a
fixture's graph changes:

    python fixtures/generate.py

Every number in the `expected` blocks is checked by `npm test` and by pytest.
"""
import json
import math
from pathlib import Path

import networkx as nx

HERE = Path(__file__).parent


def project(name, edges, exterior=None, origins=None, visual=(), groups=None, nodes=None):
    labels = list(nodes or [])
    for a, b in edges:
        for n in (a, b):
            if n not in labels:
                labels.append(n)
    group_defs = []
    node_group = {}
    if groups:
        palette = ["#e07a1f", "#3b6ea5", "#5a9a57", "#8a5aa5"]
        for i, (gname, members) in enumerate(groups.items()):
            gid = f"g{i + 1}"
            group_defs.append({"id": gid, "name": gname, "color": palette[i % len(palette)]})
            for m in members:
                node_group[m] = gid
    return {
        "format": 1,
        "name": name,
        "plan": None,
        "nodes": [
            {
                "id": n,
                "label": n,
                "x": 0,
                "y": 0,
                "group": node_group.get(n),
                **({"exterior": True} if n == exterior else {}),
            }
            for n in labels
        ],
        "links": [{"a": a, "b": b, "kind": "access"} for a, b in edges]
        + [{"a": a, "b": b, "kind": "visual"} for a, b in visual],
        "groups": group_defs,
        "origins": list(origins if origins is not None else ([exterior] if exterior else [])),
        "settings": {"visualLayer": bool(visual), "countSelf": False, "colourBy": "group"},
    }


def r(x):
    if x is None:
        return None
    if isinstance(x, float) and math.isinf(x):
        return "inf"
    return round(x, 6)


def d_k(k):
    if k < 3:
        return None
    return 2 * (k * (math.log2((k + 2) / 3) - 1) + 1) / ((k - 1) * (k - 2))


def expected(p, count_self=False):
    G = nx.Graph()
    ext = next((n["id"] for n in p["nodes"] if n.get("exterior")), None)
    G.add_nodes_from(n["id"] for n in p["nodes"])
    G.add_edges_from((l["a"], l["b"]) for l in p["links"] if l["kind"] == "access")
    V = nx.Graph()
    V.add_nodes_from(G.nodes)
    V.add_edges_from((l["a"], l["b"]) for l in p["links"] if l["kind"] == "visual")

    # depth to nearest origin: min over origins of shortest path
    depth = {n: None for n in G}
    for o in p["origins"]:
        for n, d in nx.single_source_shortest_path_length(G, o).items():
            if depth[n] is None or d < depth[n]:
                depth[n] = d

    out = {}
    comps = list(nx.connected_components(G))
    for comp in comps:
        k = len(comp)
        sub = G.subgraph(comp)
        for n in comp:
            td = sum(nx.single_source_shortest_path_length(sub, n).values())
            md = td / (k - 1) if k > 1 else None
            ra = 2 * (md - 1) / (k - 2) if k > 2 else None
            dk = d_k(k)
            rra = ra / dk if (ra is not None and dk) else None
            integ = None if rra is None else (math.inf if rra == 0 else 1 / rra)
            out[n] = {"component_size": k, "depth": depth[n], "td": td, "md": r(md),
                      "ra": r(ra), "rra": r(rra), "integration": r(integ)}

    # space types by pruning, with the chain exception
    H = G.copy()
    pruned = set()
    while True:
        leaves = [n for n in H if H.degree(n) <= 1]
        if not leaves:
            break
        pruned.update(leaves)
        H.remove_nodes_from(leaves)
    br = {frozenset(e) for e in nx.bridges(H)}
    for n in G:
        if n in pruned:
            t = "A" if G.degree(n) <= 1 else "B"
        elif all(frozenset((n, m)) in br for m in H[n]):
            t = "B"
        elif H.degree(n) == 2:
            t = "C"
        else:
            t = "D"
        out[n]["type"] = t

    # visibility
    for n in G:
        seen = set(G[n]) | set(V[n])
        out[n]["visibility"] = len(seen) + (1 if count_self else 0)
        out[n]["view_outside"] = ext is not None and n != ext and ext in seen

    spaces = [n for n in G if n != ext]
    reach = [out[n]["depth"] for n in G if out[n]["depth"] is not None]
    mds = [out[n]["md"] for n in spaces if out[n]["md"] is not None]
    ints = [out[n]["integration"] for n in spaces
            if out[n]["integration"] not in (None, "inf")]
    summary = {
        "spaces": len(spaces),
        "access_links": G.number_of_edges(),
        "visual_links": V.number_of_edges(),
        "components": len(comps),
        "max_depth": max(reach) if reach else None,
        "mean_md": r(sum(mds) / len(mds)) if mds else None,
        "mean_integration": r(sum(ints) / len(ints)) if ints else None,
        "types": {t: sum(1 for n in spaces if out[n]["type"] == t) for t in "ABCD"},
        "visual_relations": sum(out[n]["visibility"] for n in spaces),
        "spaces_with_view_outside": sum(1 for n in spaces if out[n]["view_outside"]),
    }
    return {"nodes": dict(sorted(out.items())), "summary": summary}


CRF = "M–L, L–K, K–Q, O–Q, Q–P, N–Q, Q–C, C–E, T–R, S–R, J–B, J–F, B–R, B–C, B–A, R–D, C–D, C–F, G–H, G–F, F–I, A–X, D–H, D–X, H–X, I–X"

FIXTURES = {
    "casa-rio-frio": project(
        "Casa Río Frío (Rogelio Salmona)",
        [tuple(e.split("–")) for e in CRF.split(", ")],
        exterior="X",
    ),
    "tree": project(
        "Pure tree with an exterior and some visual links",
        [("X", "a"), ("a", "b"), ("a", "c"), ("b", "d"), ("b", "e"), ("c", "f"), ("f", "g")],
        exterior="X",
        visual=[("d", "e"), ("e", "c"), ("g", "X"), ("a", "b")],
        groups={"public": ["a", "b", "c"], "private": ["d", "e", "f", "g"]},
    ),
    "ring": project(
        "Single ring of six",
        [("r1", "r2"), ("r2", "r3"), ("r3", "r4"), ("r4", "r5"), ("r5", "r6"), ("r6", "r1")],
        origins=["r1"],
    ),
    "two-rings-chain": project(
        "Two rings joined by a chain",
        [("a", "b"), ("b", "c"), ("c", "a"),
         ("c", "m1"), ("m1", "m2"), ("m2", "d"),
         ("d", "e"), ("e", "f"), ("f", "d"), ("f", "z")],
        origins=["a"],
    ),
    "disconnected-pair": project(
        "Disconnected pair: a path and a triangle",
        [("p1", "p2"), ("p2", "p3"), ("p3", "p4"), ("t1", "t2"), ("t2", "t3"), ("t3", "t1")],
        origins=["p1"],
    ),
}

def percentile(ex):
    """Integration rank 0-100 within one scenario (exterior and n/a excluded)."""
    vals = {n: v["integration"] for n, v in ex["nodes"].items() if v["integration"] is not None and not v.get("_ext")}
    num = {n: (math.inf if v == "inf" else v) for n, v in vals.items()}
    out = {}
    if len(num) == 1:
        out = {n: 50.0 for n in num}
    elif len(num) > 1:
        for n, v in num.items():
            below = sum(1 for w in num.values() if w < v)
            equal = sum(1 for w in num.values() if w == v)
            out[n] = round((below + (equal - 1) / 2) / (len(num) - 1) * 100, 6)
    return out


def compare_fixture():
    """Two scenarios of Casa Rio Frio: the base, and one with the A-X door closed and a new space Z off B."""
    base = FIXTURES["casa-rio-frio"]
    opt = json.loads(json.dumps(base))
    opt["links"] = [l for l in opt["links"] if {l["a"], l["b"]} != {"A", "X"}]
    opt["nodes"].append({"id": "Z", "label": "Z", "x": 0, "y": 0, "group": None})
    opt["links"].append({"a": "B", "b": "Z", "kind": "access"})
    p = json.loads(json.dumps(base))
    p["name"] = "Casa Rio Frio, two scenarios"
    p["scenarios"] = [
        {"id": "base", "name": "Base", "nodes": base["nodes"], "links": base["links"], "origins": base["origins"]},
        {"id": "opt", "name": "Closed garden door", "nodes": opt["nodes"], "links": opt["links"], "origins": opt["origins"]},
    ]
    p["activeScenario"] = "base"
    ea, eb = expected(base), expected(opt)
    for e, proj in ((ea, base), (eb, opt)):
        ext = next((n["id"] for n in proj["nodes"] if n.get("exterior")), None)
        if ext:
            e["nodes"][ext]["_ext"] = True
    pa, pb = percentile(ea), percentile(eb)

    def mean_depth_from_origins(e, proj):
        orig = set(proj["origins"])
        ds = [v["depth"] for n, v in e["nodes"].items()
              if not v.get("_ext") and n not in orig and v["depth"] is not None]
        return round(sum(ds) / len(ds), 6) if ds else None

    def num(x):
        return math.inf if x == "inf" else x

    rows = {}
    for n in sorted(set(ea["nodes"]) | set(eb["nodes"])):
        a, b = ea["nodes"].get(n), eb["nodes"].get(n)
        d = lambda k: (None if a is None or b is None or a[k] is None or b[k] is None
                       or math.isinf(num(a[k])) or math.isinf(num(b[k])) else round(num(b[k]) - num(a[k]), 6))
        rows[n] = {
            "status": "added" if a is None else "removed" if b is None else None,
            "pct_a": pa.get(n), "pct_b": pb.get(n),
            "d_depth": d("depth"), "d_integration": d("integration"),
        }
    for e in (ea, eb):
        for v in e["nodes"].values():
            v.pop("_ext", None)
    return {
        "fixture": "scenarios-pair",
        "project": p,
        "expected": ea,
        "expected_compare": {
            "rows": rows,
            "mean_depth_from_origins": [mean_depth_from_origins(ea, base), mean_depth_from_origins(eb, opt)],
            "type_shares_b": {t: round(eb["summary"]["types"][t] / eb["summary"]["spaces"], 6) for t in "ABCD"},
        },
    }


if __name__ == "__main__":
    cf = compare_fixture()
    (HERE / "scenarios-pair.json").write_text(json.dumps(cf, indent=2, ensure_ascii=False) + "\n")
    print("wrote scenarios-pair")
    for key, p in FIXTURES.items():
        data = {"fixture": key, "project": p, "expected": expected(p)}
        if p["settings"]["visualLayer"]:
            data["expected_count_self"] = {
                n: v["visibility"] for n, v in expected(p, count_self=True)["nodes"].items()
            }
        (HERE / f"{key}.json").write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
        print("wrote", key)
