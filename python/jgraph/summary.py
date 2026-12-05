"""Graph-wide and per-group summaries. The exterior is left out of every summary."""
from __future__ import annotations

import math
from typing import Optional

from .io import Project
from .measures import access_graph, measures as compute_measures
from .visibility import visibility as compute_visibility


def _mean(xs):
    xs = list(xs)
    return sum(xs) / len(xs) if xs else None


def summary(p: Project, table: Optional[dict] = None, vis: Optional[dict] = None, group: Optional[str] = None,
            floor: Optional[str] = None) -> dict:
    """Summary over all spaces, or over one group id or one floor id.

    "Visual relations" is the sum of the spaces' visibility counts.
    """
    table = table or compute_measures(p)
    vis = vis or compute_visibility(p)
    G = access_graph(p)
    whole = group is None and floor is None
    ids = [n for n, m in table.items() if not m["exterior"] and (group is None or m["group"] == group)
           and (floor is None or m["floor"] == floor)]
    sub = set(ids)
    links = G.number_of_edges() if whole else sum(1 for a, b in G.edges if a in sub and b in sub)
    depths = [m["depth"] for m in table.values() if m["depth"] is not None] if whole else [
        table[n]["depth"] for n in ids if table[n]["depth"] is not None]
    ints = [table[n]["integration"] for n in ids
            if table[n]["integration"] is not None and not math.isinf(table[n]["integration"])]
    total_vis = sum(vis[n]["count"] for n in ids)
    outside = sum(1 for n in ids if vis[n]["view_outside"])
    return {
        "spaces": len(ids),
        "access_links": links,
        "visual_links": sum(1 for l in p.links if l["kind"] == "visual") if whole else None,
        "max_depth": max(depths) if depths else None,
        "mean_md": _mean(table[n]["md"] for n in ids if table[n]["md"] is not None),
        "mean_integration": _mean(ints),
        "types": {t: sum(1 for n in ids if table[n]["type"] == t) for t in "ABCD"},
        "visual_relations": total_vis,
        "mean_visibility": total_vis / len(ids) if ids else None,
        "spaces_with_view_outside": outside,
        "view_outside_share": outside / len(ids) if ids else None,
    }
