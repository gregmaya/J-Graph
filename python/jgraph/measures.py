"""Depth, total depth, mean depth, RA, RRA and integration on the access graph."""
from __future__ import annotations

import math
from typing import Optional

import networkx as nx

from .io import Project
from .spacetypes import space_types


def access_graph(p: Project) -> nx.Graph:
    """Access links only. Visual links never enter the access analysis."""
    G = nx.Graph()
    G.add_nodes_from(n["id"] for n in p.nodes)
    G.add_edges_from((l["a"], l["b"]) for l in p.links if l["kind"] == "access" and l["a"] != l["b"])
    return G


def d_value(k: int) -> Optional[float]:
    """D_k (Hillier & Hanson 1984): the RA of the root of a diamond-shaped graph of k nodes."""
    if k < 3:
        return None
    return 2 * (k * (math.log2((k + 2) / 3) - 1) + 1) / ((k - 1) * (k - 2))


def origins(p: Project) -> list:
    """The project's origins, or the exterior if none are set."""
    ids = {n["id"] for n in p.nodes}
    chosen = [o for o in p.origins if o in ids]
    if chosen:
        return chosen
    return [p.exterior] if p.exterior else []


def depth_from_origins(G: nx.Graph, sources) -> dict:
    """Steps to the nearest origin (multi-source breadth-first search). None if unreachable."""
    depth = {n: None for n in G}
    if sources:
        for n, d in nx.multi_source_dijkstra_path_length(G, set(sources)).items():
            depth[n] = int(d)
    return depth


def measures(p: Project) -> dict:
    """Per-space measures, keyed by node id.

    Measures are computed per connected component, with k its number of nodes.
    Mean depth divides by k - 1 (the 2024 notebook divided by k; this is the fix).
    The exterior counts in k and in every space's TD, like any other node.
    """
    G = access_graph(p)
    depth = depth_from_origins(G, origins(p))
    types = space_types(G)
    out = {}
    for ci, comp in enumerate(nx.connected_components(G)):
        k = len(comp)
        sub = G.subgraph(comp)
        dk = d_value(k)
        for n in comp:
            td = sum(nx.single_source_shortest_path_length(sub, n).values())
            md = td / (k - 1) if k > 1 else None
            ra = 2 * (md - 1) / (k - 2) if (md is not None and k > 2) else None
            rra = ra / dk if (ra is not None and dk) else None
            integration = None if rra is None else (math.inf if rra == 0 else 1 / rra)
            out[n] = {
                "id": n,
                "label": p.label(n),
                "group": p.group_of(n),
                "floor": p.floor_of(n),
                "exterior": n == p.exterior,
                "component": ci,
                "component_size": k,
                "depth": depth[n],
                "td": td,
                "md": md,
                "ra": ra,
                "rra": rra,
                "integration": integration,
                "type": types[n],
            }
    return out
