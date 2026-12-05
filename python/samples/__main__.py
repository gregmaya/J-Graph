"""python -m samples build <adapter>… | index | check | fetch metros"""
import sys

from . import common

ADAPTERS = {"canon": "samples.canon", "dwellings": "samples.resplan", "territories": "samples.territories", "madrid": "samples.madrid",
            "denmark": "samples.denmark", "metros": "samples.metros",
            "relational": "samples.relational"}


def main(argv: list[str]) -> int:
    if argv[:2] == ["fetch", "metros"]:
        from . import metros

        for city, sha in metros.fetch().items():
            print(f"{city}: {sha}")
        print("review the snapshots, then update metros.PINS")
        return 0
    if not argv or argv[0] not in {"build", "index", "check"}:
        print(__doc__)
        return 2
    if argv[0] == "build":
        import importlib

        for cat in argv[1:] or list(ADAPTERS):
            recs = importlib.import_module(ADAPTERS[cat]).build()
            print(f"{cat}: {len(recs)} samples")
        print("wrote", common.build_index())
    elif argv[0] == "index":
        print("wrote", common.build_index())
    problems = common.check_library()
    for p in problems:
        print("PROBLEM:", p)
    print("library OK" if not problems else f"{len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
