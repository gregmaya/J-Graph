"""Draw a J-graph with Matplotlib: origins at the bottom, depth going up."""
from __future__ import annotations

from typing import Optional

from .io import Project
from .measures import access_graph, measures as compute_measures


def jgraph_layout(p: Project, table: Optional[dict] = None, sweeps: int = 8) -> dict:
    """Positions {id: (x, y)}: rows by depth, ordered by barycentre sweeps.

    Spaces unreachable from the origins go in a row above the top.
    """
    table = table or compute_measures(p)
    G = access_graph(p)
    reach = {n: m["depth"] for n, m in table.items() if m["depth"] is not None}
    max_d = max(reach.values(), default=-1)
    rows = [[n for n in G if reach.get(n) == d] for d in range(max_d + 1)]
    order = {}
    for d, row in enumerate(rows):
        if d > 0:
            row.sort(key=lambda n: min((order[m] for m in G[n] if reach.get(m) == d - 1), default=0))
        for i, n in enumerate(row):
            order[n] = i
    for s in range(sweeps):
        rng = range(1, len(rows)) if s % 2 == 0 else range(len(rows) - 2, -1, -1)
        for d in rng:
            ref = rows[d - 1] if s % 2 == 0 else rows[d + 1]
            pos = {n: i for i, n in enumerate(ref)}
            def bary(n, i):
                ps = [pos[m] for m in G[n] if m in pos]
                return sum(ps) / len(ps) if ps else i
            rows[d] = [n for _, _, n in sorted((bary(n, i), i, n) for i, n in enumerate(rows[d]))]
    unreachable = [n for n in G if n not in reach]
    if unreachable:
        rows.append(unreachable)
    width = max((len(r) for r in rows), default=1)
    xy = {}
    for d, row in enumerate(rows):
        for i, n in enumerate(row):
            xy[n] = ((i + 0.5) * width / len(row), d)
    return xy


def draw(p: Project, table: Optional[dict] = None, ax=None, color_by: str = "integration",
         show_types: bool = True, cmap: str = "viridis"):
    """Draw the J-graph. ``color_by`` is "integration", "depth", "group" or "none"."""
    import math

    import matplotlib.pyplot as plt
    import networkx as nx

    table = table or compute_measures(p)
    G = access_graph(p)
    xy = jgraph_layout(p, table)
    if ax is None:
        _, ax = plt.subplots(figsize=(8, 6))
    groups = {g["id"]: g["color"] for g in p.groups}
    if color_by == "none":
        colors = ["#ffffff" for n in G]
    elif color_by == "group":
        colors = [groups.get(table[n]["group"], "#ffffff") for n in G]
    else:
        vals = [table[n][color_by] for n in G]
        finite = [v for v in vals if v is not None and not math.isinf(v)]
        lo, hi = (min(finite), max(finite)) if finite else (0, 1)
        cm = plt.get_cmap(cmap)
        colors = [
            "#dddddd" if v is None else cm(1.0 if math.isinf(v) else (v - lo) / ((hi - lo) or 1)) for v in vals
        ]
    nx.draw_networkx_edges(G, xy, ax=ax, width=0.8, edge_color="black")
    nx.draw_networkx_nodes(G, xy, ax=ax, node_color=colors, edgecolors="black", linewidths=0.8, node_size=320)
    ext = p.exterior
    if ext:
        nx.draw_networkx_nodes(G, xy, nodelist=[ext], ax=ax, node_color="black", node_size=320)
    nx.draw_networkx_labels(G, xy, labels={n: p.label(n) for n in G}, ax=ax, font_family="monospace",
                            font_size=8, font_color="black")
    if ext:
        nx.draw_networkx_labels(G, xy, labels={ext: p.label(ext)}, ax=ax, font_family="monospace",
                                font_size=8, font_color="white")
    if show_types:
        for n, (x, y) in xy.items():
            ax.annotate(table[n]["type"], (x, y), xytext=(9, 6), textcoords="offset points",
                        fontsize=7, family="monospace", color="#555555")
    ax.set_axis_off()
    return ax
