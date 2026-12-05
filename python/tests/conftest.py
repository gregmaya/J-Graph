import sys
from pathlib import Path

# the build-time adapters (python/samples) are not part of the installed jgraph package
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
