"""Build-time adapters for the J-Graph sample library.

Each adapter writes ``public/samples/<category>/``: background images, a
thumbnail, one ``.jgraph.json`` project per sample, and ``manifest.part.json``.
``python -m samples index`` merges the parts into ``public/samples/index.json``.
See docs/samples.md.
"""
