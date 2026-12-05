"""Denmark's 98 municipalities (kommuner), by shared land border; islands joined by sea crossings.

Source: geoBoundaries (gbOpen, DNK ADM1 and ADM2, built 2023 from Wikimedia Commons; public domain),
https://github.com/wmgeolab/geoBoundaries. Inputs (not committed; in ``data/denmark/`` or
``DENMARK_DIR``), pinned by SHA-256. Neighbouring countries come from Natural Earth (see
``territories.py``).

Rules, as for the other territories: a shared land border is an access link; the parts of the
country that water separates (Funen, Lolland-Falster, Bornholm and the small islands) are joined
to the nearest land by visual links (sea crossings), which don't change the measures.
"""
from __future__ import annotations

import hashlib
import json
import os
import unicodedata
from pathlib import Path

from .common import REPO, SAMPLES, make_thumbnail, write_part, write_sample
from . import territories as T

CATEGORY = "territories"
DATA = Path(os.environ.get("DENMARK_DIR", REPO / "data" / "denmark"))
BASE_URL = "https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/DNK"
PINS = {
    "geoBoundaries-DNK-ADM1.geojson": "5aedd6ecb225af8b5bbfac416e7024d15255b4bbdb884d1d8e77b8b4a58baca9",
    "geoBoundaries-DNK-ADM2.geojson": "3da1348ab3c9149593ef5384d5b5819373b34481bd67d5bcf2a9af8bbf079eed",
}
SOURCE = {"name": "geoBoundaries (gbOpen, Denmark)", "url": "https://www.geoboundaries.org/"}
LICENCE = "LicenseRef-public-domain"
ATTRIBUTION = ("Boundaries: geoBoundaries (Runfola et al. 2020), from Wikimedia Commons, public domain; "
               "neighbours: Natural Earth. Drawn for J-Graph.")

# three-letter labels where the first three letters don't tell municipalities apart
LABEL = {
    "Copenhagen": "KBH", "Brøndby": "BRB", "Brønderslev": "BRS",
    "Fredensborg": "FDB", "Fredericia": "FCA", "Frederiksberg": "FBG", "Frederikshavn": "FHV",
    "Frederikssund": "FSU", "Herlev": "HRL", "Herning": "HRN", "Holbæk": "HBK", "Holstebro": "HST",
    "Høje-Taastrup": "HTA", "Hørsholm": "HRS", "Norddjurs": "NDJ", "Nordfyn": "NFY",
    "Ringkøbing-Skjern": "RKS", "Ringsted": "RST", "Vejen": "VJN", "Vejle": "VJL",
}
REGION_LABEL = {"Hovedstaden": "Capital Region (Hovedstaden)", "Sjælland": "Zealand (Sjælland)",
                "Syddanmark": "Southern Denmark (Syddanmark)", "Midtjylland": "Central Jutland (Midtjylland)",
                "Nordjylland": "North Jutland (Nordjylland)"}


def label(name: str) -> str:
    if name in LABEL:
        return LABEL[name]
    folded = name.upper().replace("Æ", "AE").replace("Ø", "O").replace("Å", "A")
    folded = unicodedata.normalize("NFKD", folded).encode("ascii", "ignore").decode()
    return "".join(ch for ch in folded if ch.isalpha())[:3]


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check_inputs(data: Path = DATA) -> None:
    for name, want in PINS.items():
        p = data / name
        if not p.is_file():
            level = name.split("-")[2].split(".")[0]
            raise SystemExit(f"missing {p}: download {BASE_URL}/{level}/{name}")
        if _sha256(p) != want:
            raise SystemExit(f"{p} has changed (sha256 {_sha256(p)}); review it before updating the pin")


def load(data: Path = DATA):
    """Municipalities (name -> geometry), and each one's region (by its representative point)."""
    from shapely.geometry import shape

    def feats(name):
        return [(f["properties"]["shapeName"], shape(f["geometry"]))
                for f in json.loads((data / name).read_text("utf-8"))["features"]]

    munis = dict(feats("geoBoundaries-DNK-ADM2.geojson"))
    regions = feats("geoBoundaries-DNK-ADM1.geojson")
    region_of = {}
    for m, g in munis.items():
        pt = max(getattr(g, "geoms", [g]), key=lambda p: p.area).representative_point()
        region_of[m] = min(regions, key=lambda r: r[1].distance(pt))[0]
    return munis, region_of


def build(data: Path = DATA, ne: Path = T.DATA) -> list[dict]:
    check_inputs(data)
    T.check_inputs(ne)
    munis, region_of = load(data)
    labels = {m: label(m) for m in munis}
    assert len(munis) == 98 and len(set(labels.values())) == 98, "labels must be unique"
    context = [g for p, g in T._features(ne, "ne_50m_admin_0_countries.geojson")
               if p.get("ISO_A2_EH") in {"SE", "DE", "NO", "PL"}]

    links = T.adjacency(munis, tol=0.005)   # geoBoundaries leaves gaps of up to ~0.0035° on land borders
    visual = T.sea_links(munis, links)
    frame = T.Frame(7.8, 54.45, 15.4, 57.85)
    regions = sorted(set(region_of.values()), key=lambda r: list(REGION_LABEL).index(r))
    gid = {r: f"g{i + 1}" for i, r in enumerate(regions)}
    groups = [{"id": gid[r], "name": REGION_LABEL[r], "color": T.PALETTE[i]} for i, r in enumerate(regions)]
    proj = T._project("Denmark: municipalities by shared border", frame, munis, links, labels,
                      groups, lambda m: gid[region_of[m]], origins=["KBH"], visual=visual)

    out = SAMPLES / CATEGORY
    out.mkdir(parents=True, exist_ok=True)
    sid = "denmark-municipalities"
    png = out / f"{sid}.png"
    W, H = T.render(frame, munis, context, png)
    thumb = out / f"{sid}.thumb.png"
    make_thumbnail(png, proj, thumb)
    rec = write_sample(CATEGORY, {
        "id": sid, "title": "Denmark: municipalities by shared border",
        "description": (
            "Denmark's 98 municipalities, linked where they share a land border and coloured by region. "
            "Water splits the country: Zealand, Jutland, Funen, Lolland-Falster, Bornholm and seven small "
            "islands are joined to the nearest land by visual links (sea crossings), which don't change the "
            "measures, so from Copenhagen (KBH, the root) the access graph reaches Zealand only; pick an "
            "origin on each part, or add the bridges as access links. Labels are three letters (AAR Aarhus, "
            "ODE Odense, FBG Frederiksberg…)."),
        "source": SOURCE, "licence": LICENCE, "attribution": ATTRIBUTION,
        "images": [{"id": "map", "path": f"{CATEGORY}/{png.name}", "width": W, "height": H}],
        "bounds": frame.bounds, "projection": "EPSG:3857",
        "thumbnail": f"{CATEGORY}/{thumb.name}", "level": "advanced",
        "tags": ["map", "Denmark", "borders", "islands"], "rootHint": None,
    }, proj)
    write_part(CATEGORY, [rec], adapter="denmark")
    (out / "PROVENANCE.denmark.md").write_text("\n".join([
        "# Denmark: provenance", "",
        "Built by `python/samples/denmark.py` from geoBoundaries gbOpen (Denmark, ADM1 regions and ADM2",
        "municipalities; boundary year 2018, built Dec 2023 from Wikimedia Commons; public domain):",
        f"{BASE_URL}/ADM2/ and …/ADM1/. Neighbouring countries: Natural Earth (public domain).", "",
        "Cite: Runfola, D. et al. (2020) geoBoundaries: A global database of political administrative",
        "boundaries. PLoS ONE 15(4): e0231866.", "",
        "## Inputs (SHA-256)", "", *[f"- `{k}`: `{v}`" for k, v in PINS.items()], "",
        "## Rules", "",
        "- Municipalities are spaces; two are linked (access) when they share a stretch of land border.",
        "  geoBoundaries is simplified and leaves small gaps on some land borders (Struer–Thisted, ~250 m),",
        "  so both shapes are grown by 0.005°; real straits (the Little Belt, Fanø, Mors) stay unlinked.",
        "- Parts separated by water are joined by visual links: repeatedly, the two closest municipalities",
        "  in different parts (real positions, Web Mercator distance) until the map is one piece.",
        "- Regions (groups): the region containing each municipality's representative point.",
        "- Labels: three letters; see `LABEL` in the script for the ones that needed choosing.", "",
        "## This build", "",
        f"- `{sid}`: {len(proj['nodes'])} spaces, {len(links)} access links, {len(visual)} visual links.",
        "- Sea crossings: " + ", ".join(f"{labels[a]}–{labels[b]}" for a, b in visual) + ".", "",
    ]), encoding="utf-8")
    return [rec]
