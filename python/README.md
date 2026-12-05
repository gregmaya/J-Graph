# jgraph (Python companion)

Loads a `.jgraph.json` project exported from the J-Graph web tool, computes every measure the tool shows, and draws a J-graph with Matplotlib. It is the reference the web tool is cross-checked against.

```bash
pip install "git+https://github.com/gregmaya/J-Graph.git#subdirectory=python"
```

```python
import jgraph

p = jgraph.load("casa-rio-frio.jgraph.json")
table = jgraph.measures(p)          # one dict per space
print(jgraph.summary(p, table))
jgraph.draw(p, table)               # Matplotlib J-graph
```

See `notebooks/jgraph_walkthrough.ipynb` for a full walkthrough.

Run the tests (they read the shared fixtures in `../fixtures`):

```bash
pip install -e "python[test]"
pytest python
```
