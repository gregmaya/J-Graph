"""Scenarios (variants of the graph on the same plan) and comparing two of them.

Only size-independent quantities are compared directly: integration (normalised
by the D-value), the integration rank (a percentile within each scenario), depth
in steps, and space types as shares. TD and MD grow with the number of spaces.
"""
from __future__ import annotations

import math
from typing import Optional

from .io import Project
from .measures import measures as compute_measures, origins as effective_origins


def scenarios(p: Project) -> list:
    """Every scenario as its own Project. A project without scenarios has one, "Base"."""
    raw = p.raw.get("scenarios") if p.raw else None
    if not raw:
        return [p]
    out = []
    for s in raw:
        active = s.get("id") == p.raw.get("activeScenario")
        out.append(Project(
            name=s.get("name", s.get("id", "")),
            nodes=p.nodes if active else s["nodes"],
            links=p.links if active else [{**l, "kind": l.get("kind", "access")} for l in s["links"]],
            groups=p.groups,
            origins=p.origins if active else s.get("origins", []),
            settings=p.settings,
            raw={"floors": p.raw.get("floors")} if p.raw.get("floors") else {},
        ))
    return out


def integration_percentile(p: Project, table: Optional[dict] = None) -> dict:
    """Rank of each space's integration within its scenario, 0 (least) to 100 (most).

    Ties share the average rank. The exterior and spaces with no integration are left out (None).
    """
    table = table or compute_measures(p)
    vals = {n: m["integration"] for n, m in table.items() if not m["exterior"] and m["integration"] is not None}
    out = {n: None for n in table}
    if len(vals) == 1:
        out.update({n: 50.0 for n in vals})
    elif len(vals) > 1:
        for n, v in vals.items():
            below = sum(1 for w in vals.values() if w < v)
            equal = sum(1 for w in vals.values() if w == v)
            out[n] = (below + (equal - 1) / 2) / (len(vals) - 1) * 100
    return out


def mean_depth_from_origins(p: Project, table: Optional[dict] = None) -> Optional[float]:
    """Mean depth of the J-graph from its origins: depths of the other reachable spaces over k - m."""
    table = table or compute_measures(p)
    orig = set(effective_origins(p))
    ds = [m["depth"] for n, m in table.items() if not m["exterior"] and n not in orig and m["depth"] is not None]
    return sum(ds) / len(ds) if ds else None


def compare(a: Project, b: Project) -> dict:
    """Per-space differences B - A, matched by node id, plus size-independent summaries."""
    ta, tb = compute_measures(a), compute_measures(b)
    pa, pb = integration_percentile(a, ta), integration_percentile(b, tb)

    def d(x, y):
        if x is None or y is None or math.isinf(x) or math.isinf(y):
            return None
        return y - x

    rows = {}
    for n in list(ta) + [n for n in tb if n not in ta]:
        ma, mb = ta.get(n), tb.get(n)
        rows[n] = {
            "status": "added" if ma is None else "removed" if mb is None else "same",
            "type_a": ma and ma["type"], "type_b": mb and mb["type"],
            "pct_a": pa.get(n), "pct_b": pb.get(n),
            "d_depth": d(ma and ma["depth"], mb and mb["depth"]),
            "d_integration": d(ma and ma["integration"], mb and mb["integration"]),
            "d_pct": d(pa.get(n), pb.get(n)),
        }

    def shares(t):
        spaces = [m for m in t.values() if not m["exterior"]]
        return {k: sum(1 for m in spaces if m["type"] == k) / len(spaces) if spaces else None for k in "ABCD"}

    return {
        "rows": rows,
        "mean_depth_from_origins": (mean_depth_from_origins(a, ta), mean_depth_from_origins(b, tb)),
        "type_shares": (shares(ta), shares(tb)),
    }
