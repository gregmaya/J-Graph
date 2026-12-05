<script lang="ts">
  import { references } from '../lib/references';
  import { t } from '../lib/strings';
  const NB = 'https://github.com/gregmaya/J-Graph/blob/main/notebooks/jgraph_walkthrough.ipynb';
  const COLAB = 'https://colab.research.google.com/github/gregmaya/J-Graph/blob/main/notebooks/jgraph_walkthrough.ipynb';
  const PY = 'https://github.com/gregmaya/J-Graph/tree/main/python';
</script>

<article class="methods">
  <p><a href="#/app">← {t.back}</a> · <a href="#/">{t.home}</a></p>
  <h1>Methods</h1>
  <p>
    Every number in the tool is defined here, and every one is reproduced by the companion Python module
    (<a href={PY}>python/jgraph</a>, built on NetworkX). Both are tested against the same set of graphs
    with known answers. The <a href={NB}>walkthrough notebook</a> (<a href={COLAB}>open in Colab</a>) rebuilds the
    Casa Río Frío example step by step.
  </p>

  <h2>The graph</h2>
  <p>
    Each space is a node; an <em>access link</em> joins two spaces you can walk between directly. Links are
    undirected, with no duplicates and no self-links. All measures below use access links only.
    Let <i>k</i> be the number of nodes in a connected graph and <i>d</i>(<i>i</i>, <i>j</i>) the least number of
    steps between spaces <i>i</i> and <i>j</i>.
  </p>

  <h2>Depth from origins</h2>
  <p>
    The depth of a space is <i>d</i> to the nearest origin, found by one breadth-first search started from all
    origins at once (a multi-source search). With one origin this is the classic justified graph
    (Hillier and Hanson 1984). With several origins it is an <strong>extension</strong>: each space hangs from the
    origin nearest to it. If no origin is chosen, the exterior is used.
  </p>

  <h2>Total depth, mean depth, RA, RRA, integration</h2>
  <table class="f">
    <tbody>
      <tr><td>Total depth</td><td>TD<sub>i</sub> = Σ<sub>j</sub> d(i, j)</td></tr>
      <tr><td>Mean depth</td><td>MD<sub>i</sub> = TD<sub>i</sub> / (k − 1)</td></tr>
      <tr><td>Relative asymmetry</td><td>RA<sub>i</sub> = 2(MD<sub>i</sub> − 1) / (k − 2)</td></tr>
      <tr><td>D-value</td><td>D<sub>k</sub> = 2{'{'}k[log<sub>2</sub>((k + 2)/3) − 1] + 1{'}'} / [(k − 1)(k − 2)]</td></tr>
      <tr><td>Real relative asymmetry</td><td>RRA<sub>i</sub> = RA<sub>i</sub> / D<sub>k</sub></td></tr>
      <tr><td>Integration</td><td>1 / RRA<sub>i</sub> (higher = more integrated)</td></tr>
    </tbody>
  </table>
  <ul>
    <li>
      <strong>Mean depth divides by k − 1</strong>, the number of <em>other</em> spaces. The 2024 notebook this tool
      grew from divided by <i>k</i>; that has been corrected here and in the Python module.
      The RA formula depends on it. RA is built to run from 0 to 1. A space linked directly to every other space
      has TD = k − 1, so MD = 1 and RA = 0. The end of a single corridor of <i>k</i> spaces has
      TD = 1 + 2 + … + (k − 1), so MD = k/2 and RA = 1. Dividing by <i>k</i> instead would push the first
      below 0 and keep the second from reaching 1.
    </li>
    <li>
      Per-space measures (TD, MD, RA, RRA, integration) are measured from each space to all the others. They do
      not depend on which spaces are origins: changing origins redraws the J-graph but leaves these numbers alone.
    </li>
    <li>RA needs k &gt; 2 and RRA a defined D<sub>k</sub>; below that the tool shows “n/a”.</li>
    <li>When RA = 0 (a space linked directly to every other space) integration is infinite and shown as ∞. It is left out of mean integration.</li>
    <li>
      <strong>Disconnected graphs.</strong> These measures are only defined on a connected graph. If the graph has
      several parts, each space is measured within its own part (k is the size of that part), the tool says so,
      and spaces that cannot be reached from the origins are greyed out in the J-graph.
    </li>
    <li>
      <strong>The exterior</strong> is part of the graph: it counts in k and in every space's TD, MD, RA, RRA and
      integration, and has its own row in the table. It is left out of the graph-wide and group summaries
      (number of spaces, means, type counts) and of the visual-link summary.
    </li>
  </ul>

  <h2>Space types A–D</h2>
  <p>
    Types follow the pruning rule (Hillier 1996). Remove dead ends (spaces with one link or none) repeatedly until
    none remain. Spaces removed this way are <b>A</b> if they have one link in the full graph and <b>B</b> if they
    have more. Of the spaces that remain, those with exactly two links among the remaining spaces are <b>C</b>
    and those with more are <b>D</b>.
  </p>
  <p>
    Exception: a space on a chain joining two rings survives pruning but lies on no ring. It is detected as a space
    whose links within the remainder are all bridges (removing any one of them would split the remainder) and is
    typed <b>B</b>.
  </p>
  <p>
    The rule is applied, rather than counting rings literally: counted literally, every remaining space in
    Casa Río Frío lies on fifteen or more rings and no space would be C. With pruning, C = A, G, I, J and R.
  </p>

  <h2>The J-graph drawing</h2>
  <p>
    Spaces are placed in horizontal rows by depth, origins at the bottom and depth going up. The order within each row
    starts from the breadth-first search order and is then improved by a few alternating barycentre sweeps (each
    space moves towards the average position of its neighbours in the row below or above), keeping the order with the
    fewest crossings. Links between spaces in the same row are drawn as arcs.
  </p>

  <h2>Floors</h2>
  <p>
    A building can have several floors, each with its own plan: an image and a crop of it, so two levels drawn side by
    side on one sheet can share the image. The crop only changes what is shown; spaces keep their positions on the
    drawing, so a floor can be re-cropped at any time.
  </p>
  <p>
    Floors do not change the graph. A stair or a lift is an ordinary access link between two spaces on different
    floors, so every measure (depth, MD, RA, RRA, integration and type) is computed on the whole building as one graph,
    exactly as if it were drawn on one sheet. On each plan such a link is drawn as a short stub naming the space it
    leads to. If a stair is a room in its own right, add it as a space. Per-floor summaries count the spaces on that
    floor and the links within it; links between floors belong to neither.
  </p>

  <h2>Comparing scenarios</h2>
  <p>
    A project can hold several scenarios: variants of the graph on the same plan, such as a design option with a door
    closed, a space added, or other entrances. Spaces are matched between scenarios by identity, so a space keeps its row
    in the comparison even if it is relabelled; spaces that exist in only one scenario are marked new or removed.
  </p>
  <p>
    The scenarios may have different numbers of spaces, so the comparison works with quantities that do not grow with
    <i>k</i>:
  </p>
  <ul>
    <li><strong>Integration</strong> (1/RRA) and <strong>RRA</strong>: already normalised for size by the D-value.</li>
    <li>
      <strong>Integration rank</strong>: the percentile of a space's integration within its own scenario,
      (number of spaces with lower integration + (ties − 1)/2) / (n − 1) × 100, from 0 (least integrated) to
      100 (most). The exterior is left out. It shows whether a space became more or less central relative to the rest
      of its building, whatever the size of either scenario. It is one of the colourings offered in the comparison.
    </li>
    <li><strong>Depth</strong> from origins: in steps, a unit that means the same in both scenarios.</li>
    <li><strong>Space types</strong>: as shares of all spaces, not counts.</li>
    <li><strong>Access links per space</strong>: a simple measure of how ringy the graph is.</li>
  </ul>
  <p>
    TD, MD, the number of spaces and links, the maximum depth and the mean depth from origins grow with the size of the
    graph. They are shown for each scenario and marked †, but should be compared with care when the scenarios differ in
    size.
  </p>
  <p>
    <strong>Mean depth from origins</strong> is the mean depth of the J-graph read from its root: the depths of all
    other spaces divided by their number. With one origin this is the origin's own MD, TD/(k − 1). With m origins, all
    at depth 0, they act together as the root, so the divisor is k − m. As in every summary, the exterior is not counted
    among the spaces; for Casa Río Frío from the exterior this gives 56/20 = 2.8.
  </p>

  <h2>Visual links (experimental)</h2>
  <p>
    Following Greg Maya's study of topological intervisibility at Tate Modern, a second, dotted link type records two
    spaces that see each other without being directly walkable. Visual links never change depth, MD, RA, RRA,
    integration or space type, and never move a node.
  </p>
  <ul>
    <li><strong>Visibility count</strong>: the number of spaces a space sees. Every access neighbour counts as visible, so the count is its access links plus its visual links to spaces that are not already access neighbours.</li>
    <li><strong>Count itself</strong>: a setting, off by default, because whether a space “sees itself” is debatable. When on, each space adds 1 and gets a dotted halo.</li>
    <li><strong>Notation</strong>: with the layer on, labels read as type letter and visibility count, e.g. B3. The letter is about access, the number about visibility.</li>
    <li><strong>View outside</strong>: a space has one if it has a visual or an access link to the exterior (walkable implies visible).</li>
    <li><strong>Summary</strong>: “visual relations” for a set of spaces is the sum of their visibility counts; the average per space is that sum divided by the number of spaces.</li>
  </ul>

  <h2>Privacy</h2>
  <p>The plan image is read and drawn in your browser. It is never uploaded. Projects are autosaved in this browser only, and saved to a file only when you choose to.</p>

  <h2>References</h2>
  <ul class="refs">
    {#each references as r (r.key)}
      <li>{r.text} <span class="muted">— {r.note}</span></li>
    {/each}
  </ul>
</article>

<style>
  .methods {
    max-width: 760px;
    margin: 0 auto;
    padding: 24px 20px 80px;
    line-height: 1.55;
    font-size: 15px;
  }
  h1 {
    font-family: var(--mono);
    color: var(--accent);
    font-weight: normal;
  }
  h2 {
    font-family: var(--mono);
    color: var(--accent);
    font-weight: normal;
    font-size: 16px;
    margin-top: 28px;
  }
  .f td {
    padding: 3px 14px 3px 0;
    vertical-align: top;
  }
  .f td:last-child {
    font-family: var(--mono);
    font-size: 14px;
  }
  .refs li {
    margin-bottom: 6px;
  }
</style>
