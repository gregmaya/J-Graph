"""A-D space types by pruning (Hillier 1996)."""
from __future__ import annotations

import networkx as nx


def space_types(G: nx.Graph) -> dict:
    """Remove dead ends repeatedly. Removed spaces are A (one link) or B (more).

    Of the spaces that remain, those with exactly two links among the remaining
    are C and those with more are D, except that a space whose remaining links
    are all bridges sits on a chain joining rings, on no ring, and is B.
    """
    H = G.copy()
    pruned = set()
    while True:
        leaves = [n for n in H if H.degree(n) <= 1]
        if not leaves:
            break
        pruned.update(leaves)
        H.remove_nodes_from(leaves)
    bridges = {frozenset(e) for e in nx.bridges(H)}
    types = {}
    for n in G:
        if n in pruned:
            types[n] = "A" if G.degree(n) <= 1 else "B"
        elif all(frozenset((n, m)) in bridges for m in H[n]):
            types[n] = "B"
        else:
            types[n] = "C" if H.degree(n) == 2 else "D"
    return types
