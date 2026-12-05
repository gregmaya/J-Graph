import json
import shutil

import pytest

from samples import common


def test_library_is_valid():
    assert common.check_library() == []


def test_casa_rio_frio_sample_matches_the_main_example():
    ex = json.loads((common.REPO / "examples" / "casa-rio-frio.jgraph.json").read_text(encoding="utf-8"))
    sm = json.loads((common.SAMPLES / "canon" / "casa-rio-frio.jgraph.json").read_text(encoding="utf-8"))
    for key in ("nodes", "links", "floors", "groups", "origins", "scenarios"):
        assert sm[key] == ex[key], key
    assert sm["images"] == []  # images live beside the project


@pytest.fixture
def library(tmp_path):
    shutil.copytree(common.SAMPLES, tmp_path / "samples")
    return tmp_path / "samples"


def _edit(path, fn):
    d = json.loads(path.read_text(encoding="utf-8"))
    fn(d)
    path.write_text(json.dumps(d), encoding="utf-8")


def test_check_catches_wrong_image_size(library):
    _edit(library / "index.json", lambda d: d["samples"][0]["images"][0].update(width=10))
    assert any("manifest says 10x" in p for p in common.check_library(library))


def test_check_catches_unknown_licence_and_missing_file(library):
    def bad(d):
        d["samples"][0]["licence"] = "All-rights-reserved"
        d["samples"][0]["thumbnail"] = "canon/nope.png"
    _edit(library / "index.json", bad)
    probs = common.check_library(library)
    assert any("licence" in p for p in probs) and any("missing file" in p for p in probs)


def test_check_catches_space_outside_its_image(library):
    _edit(library / "canon" / "casa-rio-frio.jgraph.json", lambda d: d["nodes"][1].update(x=5000))
    assert any("outside its image" in p for p in common.check_library(library))


def test_check_catches_stats_and_floor_image(library):
    def bad(d):
        d["floors"][0]["imageId"] = "ghost"
    _edit(library / "canon" / "casa-rio-frio.jgraph.json", bad)
    _edit(library / "index.json", lambda d: d["samples"][0]["stats"].update(spaces=3))
    probs = common.check_library(library)
    assert any("unknown image ghost" in p for p in probs) and any("stats" in p for p in probs)
