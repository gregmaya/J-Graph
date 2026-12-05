"""Canon buildings: hand-made samples.

Casa Río Frío (Rogelio Salmona) is J-Graph's main example; its sample is built
from examples/casa-rio-frio.jgraph.json so the two never drift apart.
"""
from __future__ import annotations

import base64
import json

from .common import REPO, SAMPLES, make_thumbnail, write_part, write_sample

EXAMPLE = REPO / "examples" / "casa-rio-frio.jgraph.json"

CASA_RIO_FRIO = {
    "id": "casa-rio-frio",
    "title": "Casa Río Frío, Rogelio Salmona (2000)",
    "description": "Cota, Colombia. Two levels and two scenarios: the house as built, and without its exterior.",
    "source": {"name": "Greg Maya, J-graph workshop (2019)", "url": "https://gregmaya.github.io/portfolio/"},
    # placeholder until Greg confirms the terms for the plan drawings
    "licence": "LicenseRef-courtesy-greg-maya",
    "attribution": "Casa en Río Frío, Rogelio Salmona (2000). Plans from Greg Maya’s 2019 workshop material.",
    "level": "intermediate",
    "tags": ["house", "two floors", "scenarios"],
    "rootHint": None,
}


def build() -> list[dict]:
    project = json.loads(EXAMPLE.read_text(encoding="utf-8"))
    out = SAMPLES / "canon"
    out.mkdir(parents=True, exist_ok=True)
    images = []
    for im in project["images"]:
        head, data = im["image"].split(",", 1)
        assert head == "data:image/png;base64", head
        png = out / f"{CASA_RIO_FRIO['id']}.png"
        png.write_bytes(base64.b64decode(data))
        images.append({"id": im["id"], "path": f"canon/{png.name}", "width": im["width"], "height": im["height"]})
    thumb = out / f"{CASA_RIO_FRIO['id']}.thumb.png"
    make_thumbnail(out / f"{CASA_RIO_FRIO['id']}.png", project, thumb)
    rec = write_sample("canon", {**CASA_RIO_FRIO, "images": images, "thumbnail": f"canon/{thumb.name}"}, project)
    write_part("canon", [rec])
    return [rec]
