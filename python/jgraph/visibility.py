"""Experimental visual-links layer (topological intervisibility)."""
from __future__ import annotations

from typing import Optional

from .io import Project


def visibility(p: Project, count_self: Optional[bool] = None) -> dict:
    """Per space: how many spaces it sees, and whether it has a view outside.

    Every access neighbour counts as visible; visual links add spaces not already
    access neighbours. With ``count_self`` each space adds 1 for itself (defaults
    to the project's setting, off by default). A space has a view outside if it
    has any link, access or visual, to the exterior.
    """
    if count_self is None:
        count_self = bool(p.settings.get("countSelf", False))
    seen = {n["id"]: set() for n in p.nodes}
    for l in p.links:
        if l["a"] == l["b"]:
            continue
        seen[l["a"]].add(l["b"])
        seen[l["b"]].add(l["a"])
    ext = p.exterior
    return {
        n: {"count": len(s) + (1 if count_self else 0), "view_outside": ext is not None and n != ext and ext in s}
        for n, s in seen.items()
    }
