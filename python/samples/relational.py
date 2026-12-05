"""Relational networks: graphs with no plan or map behind them, laid out automatically.

The J-graph reads any graph, not only buildings: here the "spaces" are families, people or
characters, and a link is a relation (a marriage, a friendship, a shared scene). With no
background, positions come from a seeded force-directed layout, so a rebuild gives the same
drawing; they carry no meaning beyond keeping the drawing readable.

The data ship with NetworkX (``networkx.generators.social``), each a classic in network analysis:

- Florentine families: Padgett, J. F. and Ansell, C. K. (1993) Robust action and the rise of the
  Medici, 1400–1434. American Journal of Sociology 98(6), 1259–1319. Marriage ties.
- Zachary's karate club: Zachary, W. W. (1977) An information flow model for conflict and fission
  in small groups. Journal of Anthropological Research 33(4), 452–473.
- Les Misérables: Knuth, D. E. (1993) The Stanford GraphBase. Co-appearance of characters in
  Victor Hugo's novel.
"""
from __future__ import annotations

from .common import SAMPLES, make_thumbnail, write_part, write_sample
from .metros import short_labels

CATEGORY = "relational"
SIZE = (1000, 760)   # the drawing's extent in pixels; there is no image
MARGIN = 60


def layout(G, seed: int = 7, iterations: int = 300) -> dict:
    """Seeded force-directed positions, scaled into the drawing's extent (y down)."""
    import networkx as nx

    pos = nx.spring_layout(G, seed=seed, iterations=iterations)
    xs = [p[0] for p in pos.values()]
    ys = [p[1] for p in pos.values()]
    w, h = SIZE
    sx = (w - 2 * MARGIN) / ((max(xs) - min(xs)) or 1)
    sy = (h - 2 * MARGIN) / ((max(ys) - min(ys)) or 1)
    s = min(sx, sy)
    ox = (w - (max(xs) - min(xs)) * s) / 2
    oy = (h - (max(ys) - min(ys)) * s) / 2
    return {n: (round(ox + (p[0] - min(xs)) * s, 1), round(h - (oy + (p[1] - min(ys)) * s), 1)) for n, p in pos.items()}


def project(name, G, labels, names, pos, origins, groups=(), group_of=None, scenarios=None, colour_by="integration"):
    nodes = [{"id": labels[n], "label": labels[n], "name": names[n], "x": pos[n][0], "y": pos[n][1],
              "group": group_of(n) if group_of else None, "floor": "f1"} for n in sorted(G, key=lambda n: labels[n])]
    links = sorted(({"a": min(labels[a], labels[b]), "b": max(labels[a], labels[b]), "kind": "access"}
                    for a, b in G.edges()), key=lambda l: (l["a"], l["b"]))
    out = {
        "format": 1, "name": name, "plan": None, "images": [],
        "floors": [{"id": "f1", "name": "Diagram", "imageId": None, "crop": None}],
        "nodes": nodes, "links": links, "groups": list(groups), "origins": [labels[o] for o in origins],
        "settings": {"visualLayer": False, "countSelf": False, "colourBy": colour_by,
                     "planOpacity": 0.9, "planVisible": True},
    }
    if scenarios:
        # same spaces and links, different origins: compare how the graph reads from each
        out["scenarios"] = [{"id": sid, "name": sname, "nodes": nodes, "links": links,
                             "origins": [labels[o] for o in orig]} for sid, sname, orig in scenarios]
        out["activeScenario"] = scenarios[0][0]
        out["origins"] = out["scenarios"][0]["origins"]
    return out


def build() -> list[dict]:
    import networkx as nx

    out = SAMPLES / CATEGORY
    out.mkdir(parents=True, exist_ok=True)
    records = []

    def save(sid, title, description, level, proj, source, licence, attribution, tags):
        thumb = out / f"{sid}.thumb.png"
        make_thumbnail(None, proj, thumb)
        records.append(write_sample(CATEGORY, {
            "id": sid, "title": title, "description": description, "source": source, "licence": licence,
            "attribution": attribution, "images": [], "thumbnail": f"{CATEGORY}/{thumb.name}", "level": level,
            "tags": tags, "rootHint": None,
        }, proj))

    nx_source = {"name": "NetworkX example datasets", "url": "https://networkx.org/documentation/stable/reference/generators.html#module-networkx.generators.social"}

    # Florentine families: marriages, from the Medici and from the Strozzi
    G = nx.florentine_families_graph()
    labels = {n: n[:3].upper() for n in G}
    assert len(set(labels.values())) == len(G)
    proj = project("Florentine families: marriages", G, labels, {n: n for n in G}, layout(G, seed=3),
                   ["Medici"], scenarios=[("medici", "from the Medici", ["Medici"]),
                                          ("strozzi", "from the Strozzi", ["Strozzi"])])
    save("florentine-families", "Florentine families: marriages (1430s)",
         f"{len(G)} leading families of Renaissance Florence, linked by marriage. Two scenarios read the same "
         "graph from the Medici and from the Strozzi, their richer rivals: compare them to see why Padgett "
         "and Ansell argued the Medici's position in the network, not their wealth, made them. No plan: "
         "positions are an automatic layout.",
         "beginner", proj, nx_source, "LicenseRef-published-research-data",
         "Data: Padgett and Ansell (1993), via NetworkX. Laid out for J-Graph.", ["relational", "social", "history"])

    # Zachary's karate club: friendships, the two factions as groups
    G = nx.karate_club_graph()
    labels = {n: str(n + 1) for n in G}   # Zachary numbers members 1–34
    names = {n: "the instructor (Mr Hi)" if n == 0 else "the club officer" if n == 33 else f"member {n + 1}" for n in G}
    groups = [{"id": "hi", "name": "Mr Hi's faction", "color": "#3b6ea5"},
              {"id": "off", "name": "Officer's faction", "color": "#c0504d"}]
    proj = project("Zachary's karate club: friendships", G, labels, names, layout(G, seed=5), [0], groups,
                   lambda n: "hi" if G.nodes[n]["club"] == "Mr. Hi" else "off",
                   scenarios=[("hi", "from the instructor", [0]), ("officer", "from the officer", [33])],
                   colour_by="group")
    save("karate-club", "Zachary's karate club: friendships",
         "34 members of a university karate club (1970s), linked where they met outside the club. A dispute "
         "split the club in two; the groups show which side each member joined. Two scenarios read the graph "
         "from the instructor (1) and from the club officer (34). No plan: positions are an automatic layout.",
         "intermediate", proj, nx_source, "LicenseRef-published-research-data",
         "Data: Zachary (1977), via NetworkX. Laid out for J-Graph.", ["relational", "social"])

    # Les Misérables: co-appearance, from Valjean
    G = nx.les_miserables_graph()
    labels = short_labels({n: n for n in G})
    proj = project("Les Misérables: characters who meet", G, labels, {n: n for n in G}, layout(G, seed=11),
                   ["Valjean"])
    save("les-miserables", "Les Misérables: characters who meet",
         f"{len(G)} characters of Victor Hugo's novel, linked when they appear in the same chapter. Root: Jean "
         "Valjean. Labels are short codes; hover a space, or see the table, for the name. No plan: positions "
         "are an automatic layout.",
         "advanced", proj, {"name": "Knuth, The Stanford GraphBase, via NetworkX",
                            "url": "https://www-cs-faculty.stanford.edu/~knuth/sgb.html"},
         "LicenseRef-stanford-graphbase", "Data: Knuth (1993), The Stanford GraphBase, via NetworkX. Laid out for J-Graph.",
         ["relational", "literature"])

    write_part(CATEGORY, records, adapter="relational")
    (out / "PROVENANCE.md").write_text("\n".join([
        "# Relational networks: provenance", "",
        "Built by `python/samples/relational.py` from the datasets that ship with NetworkX.", "",
        "- Florentine families (marriages): Padgett and Ansell (1993), American Journal of Sociology 98(6).",
        "- Zachary's karate club: Zachary (1977), Journal of Anthropological Research 33(4). Factions from",
        "  the `club` attribute NetworkX records.",
        "- Les Misérables (co-appearance): Knuth (1993), The Stanford GraphBase.", "",
        "These are research datasets published with the papers and freely redistributed for teaching and",
        "research; they are credited in every sample, export and on the home page.", "",
        "## Rules", "",
        "- People, families or characters are spaces; a relation is an access link.",
        "- No background: positions are a seeded spring layout (NetworkX), scaled to 1000 × 760 px.",
        "  They carry no meaning; drag them freely.",
        "- Florentine families and the karate club come with two scenarios, the same graph read from two",
        "  rivals, ready to compare.", "",
    ]), encoding="utf-8")
    return records
