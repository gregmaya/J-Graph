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
    return {"nodes": out, "summary": summary}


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

if __name__ == "__main__":
    for key, p in FIXTURES.items():
        data = {"fixture": key, "project": p, "expected": expected(p)}
        if p["settings"]["visualLayer"]:
            data["expected_count_self"] = {
                n: v["visibility"] for n, v in expected(p, count_self=True)["nodes"].items()
            }
        (HERE / f"{key}.json").write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
        print("wrote", key)
