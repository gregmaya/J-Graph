"""Read `.jgraph.json` project files (format 1)."""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional


@dataclass
class Project:
    name: str
    nodes: list  # dicts with id, label, x, y, group, exterior?
    links: list  # dicts with a, b, kind ("access" | "visual")
    groups: list = field(default_factory=list)
    origins: list = field(default_factory=list)
    settings: dict = field(default_factory=dict)
    raw: dict = field(default_factory=dict, repr=False)

    @property
    def exterior(self) -> Optional[str]:
        return next((n["id"] for n in self.nodes if n.get("exterior")), None)

    def label(self, node_id: str) -> str:
        return next((n.get("label", node_id) for n in self.nodes if n["id"] == node_id), node_id)

    @property
    def attribution(self) -> Optional[dict]:
        """Source and licence of the plan, if the project came from the sample library."""
        return (self.raw or {}).get("attribution")

    @property
    def floors(self) -> list:
        """Floors, bottom first. Projects without floors have one."""
        return (self.raw or {}).get("floors") or [{"id": "f1", "name": "Floor 1"}]

    def floor_of(self, node_id: str) -> str:
        ids = [f["id"] for f in self.floors]
        fl = next((n.get("floor") for n in self.nodes if n["id"] == node_id), None)
        return fl if fl in ids else ids[0]

    def group_of(self, node_id: str) -> Optional[str]:
        return next((n.get("group") for n in self.nodes if n["id"] == node_id), None)


def loads(text: str) -> Project:
    raw = json.loads(text)
    if "project" in raw and "expected" in raw:  # a cross-check fixture
        raw = raw["project"]
    if raw.get("format") != 1:
        raise ValueError(f"unsupported format: {raw.get('format')!r}")
    return Project(
        name=raw.get("name", "Untitled"),
        nodes=raw["nodes"],
        links=[{**l, "kind": l.get("kind", "access")} for l in raw["links"]],
        groups=raw.get("groups", []),
        origins=raw.get("origins", []),
        settings=raw.get("settings", {}),
        raw=raw,
    )


def load(path) -> Project:
    return loads(Path(path).read_text(encoding="utf-8"))
