<!--
  #/embed/mini: the smallest J-Graph, for a column of prose. One idea only:
  a justified graph changes when you change where you stand. Click (or Tab + Enter)
  any space and the J-graph re-lays itself out from there.
  Casa Río Frío, base scenario, every floor in the graph; the plan inset shows the
  floor of the current origin. Never reads or writes localStorage or the saved project.
-->
<script lang="ts">
  import '@fontsource-variable/schibsted-grotesk';
  import { onMount } from 'svelte';
  import { cubicInOut } from 'svelte/easing';
  import example from '../../examples/casa-rio-frio.jgraph.json';
  import { analyse, allScenarios, BASE_ID, floorOf, floorRect, imageOf, jLayout, parseProject, scenarioProject, type Analysis, type JLayout } from '../lib/graph';
  import { colourScale, nodeFill } from '../lib/nodeStyle';
  import { inkOn, viridisStops } from '../lib/colour';
  import { arc } from '../lib/jgraphGeometry';
  import { t } from '../lib/strings';

  // --- data: the example's base scenario, analysed once per possible origin ---------------
  const full = parseProject(JSON.stringify(example));
  const base = allScenarios(full).find((s) => s.id === BASE_ID) ?? allScenarios(full)[0];
  const p = scenarioProject(full, base);
  const byId = new Map(p.nodes.map((n) => [n.id, n]));
  const entrance = p.nodes.find((n) => n.exterior)?.id ?? p.nodes[0].id;
  const per = new Map<string, { a: Analysis; L: JLayout }>();
  for (const n of p.nodes) {
    const a = analyse({ ...p, origins: [n.id] });
    per.set(n.id, { a, L: jLayout(a.adj, new Map([...a.nodes].map(([id, m]) => [id, m.depth]))) });
  }
  const a0 = per.get(entrance)!.a;
  // integration doesn't depend on the origin, so the colours stay put while the graph moves
  const pi = { ...p, settings: { ...p.settings, colourBy: 'integration' as const } };
  const scale = colourScale(pi, a0);
  const fill = new Map(p.nodes.map((n) => [n.id, nodeFill(pi, a0, scale, n.id)]));
  const access = p.links.filter((l) => l.kind === 'access');
  // one scale for every origin, so nodes keep their size and rows their height
  const maxRows = Math.max(...[...per.values()].map(({ L }) => L.rows.length + (L.unreachable.length ? 1 : 0)));
  const maxWide = Math.max(...[...per.values()].map(({ L }) => Math.max(...L.rows.map((r) => r.length), L.unreachable.length)));
  // keyboard order: the entrance first, then by letter
  const tabOrder = [...p.nodes].sort((x, y) => (x.exterior ? -1 : y.exterior ? 1 : x.label.localeCompare(y.label)));
  const credit = t.miniPlanCredit;

  const startOrigin = (() => {
    const m = location.hash.match(/[?&]origin=([^&]+)/);
    const want = m ? decodeURIComponent(m[1]) : '';
    return p.nodes.find((n) => n.id === want || n.label === want)?.id ?? entrance;
  })();

  // --- state -----------------------------------------------------------------------------
  let origin = $state(startOrigin);
  let hovered = $state<string | null>(null);
  let planOpen = $state(false);
  let W = $state(560);
  let H = $state(360);
  const narrow = $derived(W < 480 || W / Math.max(H, 1) < 1.2);
  const insetW = $derived(narrow ? Math.min(170, Math.round(W * 0.48)) : Math.round(Math.min(180, Math.max(110, W * 0.26))));
  const gw = $derived(narrow ? W : W - insetW - 10);
  const cur = $derived(per.get(origin)!);
  const depthMax = $derived(cur.a.maxDepth ?? 0);
  const originNode = $derived(byId.get(origin)!);

  // --- J-graph geometry in screen pixels (the SVG's viewBox is its own size) ------------
  const PAD_TOP = 34; // room for the reset button and the plan toggle
  const PAD_BOTTOM = 18;
  const PAD_LEFT = 26; // depth numbers
  const PAD_RIGHT = 12;
  const grid = $derived.by(() => {
    const ih = Math.max(40, H - PAD_TOP - PAD_BOTTOM);
    const iw = Math.max(40, gw - PAD_LEFT - PAD_RIGHT);
    const rowGap = Math.min(78, ih / Math.max(1, maxRows - 1));
    const colGap = Math.min(64, iw / Math.max(1, maxWide));
    const r = Math.max(7, Math.min(13, colGap * 0.36, rowGap * 0.32));
    const bottom = PAD_TOP + (ih + rowGap * (maxRows - 1)) / 2;
    return { rowGap, colGap, r, bottom, cx: PAD_LEFT + iw / 2 };
  });
  type Pos = Map<string, { x: number; y: number; row: number }>;
  function place(L: JLayout): Pos {
    const g = grid;
    const pos: Pos = new Map();
    const put = (ids: string[], row: number) =>
      ids.forEach((id, i) => pos.set(id, { x: g.cx + (i - (ids.length - 1) / 2) * g.colGap, y: g.bottom - row * g.rowGap, row }));
    L.rows.forEach(put);
    if (L.unreachable.length) put(L.unreachable, L.rows.length);
    return pos;
  }
  const target = $derived(place(cur.L));
  const rowsY = $derived(Array.from({ length: maxRows }, (_, d) => grid.bottom - d * grid.rowGap));

  // --- the re-layout animation: from a snapshot of what was on screen to the new layout ----
  const DURATION = 420;
  let from = $state<Pos | null>(null);
  let k = $state(1); // eased progress, 0 → 1
  let raf = 0;
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const shown: Pos = $derived.by(() => {
    if (!from || k >= 1) return target;
    const out: Pos = new Map();
    for (const [id, q] of target) {
      const f = from.get(id) ?? q;
      out.set(id, { x: f.x + (q.x - f.x) * k, y: f.y + (q.y - f.y) * k, row: q.row });
    }
    return out;
  });
  const lift = (id1: string, id2: string, pos: Pos | null) => {
    const q1 = pos?.get(id1);
    const q2 = pos?.get(id2);
    return q1 && q2 && q1.row === q2.row ? 0.35 : 0;
  };

  function setOrigin(id: string) {
    if (id === origin) return;
    cancelAnimationFrame(raf);
    if (reduced) {
      from = null;
      k = 1;
      origin = id;
      return;
    }
    from = new Map(shown);
    k = 0;
    origin = id;
    const t0 = performance.now();
    const step = (now: number) => {
      const x = Math.min(1, (now - t0) / DURATION);
      k = cubicInOut(x);
      if (x < 1) raf = requestAnimationFrame(step);
      else from = null;
    };
    raf = requestAnimationFrame(step);
  }
  onMount(() => () => cancelAnimationFrame(raf));

  function keyOrigin(e: KeyboardEvent, id: string) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setOrigin(id);
    }
  }
  const hoverOn = (e: PointerEvent, id: string) => {
    if (e.pointerType === 'mouse') hovered = id;
  };

  // --- plan inset: the floor of the current origin -----------------------------------------
  const floor = $derived(p.floors.find((f) => f.id === floorOf(p, originNode)) ?? p.floors[0]);
  const img = $derived(imageOf(p, floor));
  const rect = $derived(floorRect(p, floor));
  const here = $derived(p.nodes.filter((n) => floorOf(p, n) === floor?.id));
  const hereIds = $derived(new Set(here.map((n) => n.id)));
  const vb = $derived.by(() => {
    const xs = here.map((n) => n.x);
    const ys = here.map((n) => n.y);
    if (rect) xs.push(rect.x, rect.x + rect.w), ys.push(rect.y, rect.y + rect.h);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const pad = Math.max(x1 - x0, y1 - y0) * 0.05;
    return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
  });
  const insetMaxH = $derived(Math.max(60, H - (narrow ? 70 : 40)));
  const insetH = $derived(Math.min(insetMaxH, (insetW * vb.h) / vb.w));
  const u = $derived(Math.max(vb.w / insetW, vb.h / insetH)); // plan units per screen pixel
  const clipId = 'mini-crop';
</script>

<div class="mini">
  <div class="stage" bind:clientWidth={W} bind:clientHeight={H}>
    <svg
      class="jg"
      width={gw}
      height={H}
      viewBox={`0 0 ${gw} ${H}`}
      role="group"
      aria-label={t.miniGraphLabel('Casa Río Frío')}
    >
      <g class="axis" aria-hidden="true">
        {#each rowsY as y, d (d)}
          <g class="row" class:on={d <= depthMax}>
            <line x1={PAD_LEFT - 6} x2={gw - PAD_RIGHT} y1={y} y2={y} />
            <text x={PAD_LEFT - 10} {y}>{d}</text>
          </g>
        {/each}
      </g>
      <g class="links" aria-hidden="true">
        {#each access as l (l.a + '|' + l.b)}
          {@const pa = shown.get(l.a)}
          {@const pb = shown.get(l.b)}
          {#if pa && pb}
            {@const lf = from ? lift(l.a, l.b, from) + (lift(l.a, l.b, target) - lift(l.a, l.b, from)) * k : lift(l.a, l.b, target)}
            <path d={arc(pa, pb, lf)} class:hi={hovered === l.a || hovered === l.b} />
          {/if}
        {/each}
      </g>
      <g class="nodes">
        {#each tabOrder as n (n.id)}
          {@const q = shown.get(n.id)}
          {#if q}
            {@const f = fill.get(n.id) ?? '#fff'}
            {@const d = cur.a.nodes.get(n.id)?.depth}
            <g
              class="nd"
              role="button"
              tabindex="0"
              aria-label={n.label}
              aria-pressed={n.id === origin}
              data-depth={d ?? ''}
              onclick={() => setOrigin(n.id)}
              onkeydown={(e) => keyOrigin(e, n.id)}
              onpointerenter={(e) => hoverOn(e, n.id)}
              onpointerleave={() => (hovered = null)}
            >
              {#if hovered === n.id}
                <circle class="hov" cx={q.x} cy={q.y} r={grid.r + 6} />
              {/if}
              {#if n.id === origin}
                <circle class="ring" cx={q.x} cy={q.y} r={grid.r + 4} />
              {/if}
              <circle class="node" cx={q.x} cy={q.y} r={grid.r} fill={f} />
              <text x={q.x} y={q.y} font-size={Math.round(grid.r * (n.label.length > 1 ? 0.75 : 0.95))} fill={inkOn(f)}>{n.label}</text>
            </g>
          {/if}
        {/each}
      </g>
    </svg>

    {#if origin !== entrance}
      <button class="reset" onclick={() => setOrigin(entrance)}>↺ {t.miniReset}</button>
    {/if}
    {#if narrow}
      <button class="ptoggle" aria-expanded={planOpen} onclick={() => (planOpen = !planOpen)}>{planOpen ? t.miniHidePlan : t.miniPlan}</button>
    {/if}

    {#if !narrow || planOpen}
      <figure class="inset" class:overlay={narrow} style:width={`${insetW}px`}>
        <figcaption>{t.miniPlan} · {floor?.name}</figcaption>
        <svg width={insetW} height={insetH} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} role="group" aria-label={t.miniPlanLabel(floor?.name ?? '')}>
          {#if img && rect}
            <defs><clipPath id={clipId}><rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} /></clipPath></defs>
            <image href={img.image} x="0" y="0" width={img.width} height={img.height} opacity={p.settings.planOpacity} clip-path={`url(#${clipId})`} />
          {/if}
          {#each access as l (l.a + '|' + l.b)}
            {@const na = byId.get(l.a)}
            {@const nb = byId.get(l.b)}
            {#if na && nb && hereIds.has(na.id) && hereIds.has(nb.id)}
              <line class="pl" x1={na.x} y1={na.y} x2={nb.x} y2={nb.y} stroke-width={1 * u} />
            {/if}
          {/each}
          {#each here as n (n.id)}
            <g
              class="pn"
              role="button"
              tabindex="-1"
              aria-label={n.label}
              onclick={() => setOrigin(n.id)}
              onkeydown={(e) => keyOrigin(e, n.id)}
              onpointerenter={(e) => hoverOn(e, n.id)}
              onpointerleave={() => (hovered = null)}
            >
              <!-- a larger invisible target, easier to tap -->
              <circle cx={n.x} cy={n.y} r={9 * u} fill="transparent" />
              {#if n.id === origin}<circle class="ring" cx={n.x} cy={n.y} r={8 * u} stroke-width={2 * u} />{/if}
              {#if hovered === n.id}<circle class="hov" cx={n.x} cy={n.y} r={9 * u} />{/if}
              <circle class="node" cx={n.x} cy={n.y} r={4.5 * u} fill={fill.get(n.id)} stroke-width={1 * u} />
              {#if hovered === n.id}
                <text class="plbl" x={n.x + 8 * u} y={n.y} font-size={11 * u} stroke-width={3 * u}>{n.label}</text>
              {/if}
            </g>
          {/each}
        </svg>
        <span class="credit">{credit}</span>
      </figure>
    {/if}
  </div>

  <footer>
    <p class="state" aria-live="polite">
      {t.miniOrigin(originNode.label, !!originNode.exterior)} · {cur.a.maxDepth ? t.miniDeepest(depthMax) : t.miniNoDepth}
    </p>
    <div class="row2">
      <span class="legend" aria-label={`${t.miniIntegration}: ${t.miniLow} to ${t.miniHigh}`}>
        {t.miniIntegration}
        <span class="lo">{t.miniLow}</span>
        <span class="ramp" style:background={`linear-gradient(90deg, ${viridisStops.join(', ')})`}></span>
        <span class="hi">{t.miniHigh}</span>
      </span>
      <a href="./#/example/casa-rio-frio" target="_blank" rel="noopener">{t.miniOpenFull} ↗</a>
    </div>
  </footer>
</div>

<style>
  :global(html),
  :global(body) {
    height: 100%;
    overflow: hidden;
  }
  :global(#app) {
    height: 100%;
  }
  .mini {
    --ink: #111;
    --accent: #e07a1f;
    font-family: 'Schibsted Grotesk Variable', 'Helvetica Neue', Helvetica, Arial, sans-serif;
    color: var(--ink);
    background: #fff;
    height: 100%;
    display: flex;
    flex-direction: column;
    min-width: 0;
    overflow: hidden;
  }
  .stage {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }
  .jg {
    position: absolute;
    left: 0;
    top: 0;
    display: block;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    font-family: inherit;
  }
  .axis line {
    stroke: #eee;
    stroke-width: 1;
  }
  .axis text {
    font-size: 10px;
    fill: #999;
    text-anchor: end;
    dominant-baseline: central;
  }
  .axis .row {
    opacity: 0;
    transition: opacity 0.3s;
  }
  .axis .row.on {
    opacity: 1;
  }
  .links path {
    fill: none;
    stroke: var(--ink);
    stroke-width: 1;
  }
  .links path.hi {
    stroke: var(--accent);
    stroke-width: 1.6;
  }
  .nd {
    cursor: pointer;
    outline: none;
  }
  .node {
    stroke: var(--ink);
    stroke-width: 1;
  }
  .nd text {
    text-anchor: middle;
    dominant-baseline: central;
    pointer-events: none;
    font-weight: 500;
  }
  .ring {
    fill: none;
    stroke: var(--accent);
    stroke-width: 2.2;
  }
  .hov {
    fill: var(--accent);
    opacity: 0.3;
  }
  .nd:focus-visible .node {
    stroke: var(--accent);
    stroke-width: 3;
  }
  @media (prefers-reduced-motion: reduce) {
    .axis .row {
      transition: none;
    }
  }

  button {
    font: inherit;
    font-size: 12px;
    line-height: 1.2;
    color: var(--ink);
    background: #fff;
    border: 1px solid var(--ink);
    border-radius: 0;
    padding: 3px 8px;
    cursor: pointer;
  }
  button:hover,
  button:focus-visible {
    border-color: var(--accent);
    color: var(--accent);
    outline: none;
  }
  .reset {
    position: absolute;
    left: 0;
    top: 4px;
  }
  .ptoggle {
    position: absolute;
    right: 0;
    top: 4px;
  }

  .inset {
    position: absolute;
    right: 0;
    bottom: 6px;
    margin: 0;
    background: #fff;
  }
  .inset.overlay {
    top: 34px;
    bottom: auto;
    border: 1px solid var(--ink);
    padding: 6px;
    box-sizing: content-box;
    z-index: 2;
  }
  .inset figcaption,
  .credit {
    display: block;
    font-size: 10.5px;
    color: #666;
    line-height: 1.3;
  }
  .inset figcaption {
    margin-bottom: 3px;
  }
  .credit {
    margin-top: 2px;
    font-size: 9.5px;
    color: #888;
  }
  .inset svg {
    display: block;
    overflow: visible;
  }
  .pl {
    stroke: var(--ink);
    opacity: 0.8;
  }
  .pn {
    cursor: pointer;
    outline: none;
  }
  .plbl {
    fill: var(--ink);
    stroke: #fff;
    paint-order: stroke;
    dominant-baseline: central;
    pointer-events: none;
    font-weight: 600;
  }

  footer {
    flex: none;
    border-top: 1px solid var(--ink);
    padding: 6px 0 2px;
    font-size: 12.5px;
    line-height: 1.35;
  }
  .state {
    margin: 0 0 4px;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .row2 {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 11.5px;
    color: #555;
  }
  .legend {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
  }
  .ramp {
    display: inline-block;
    width: 56px;
    height: 7px;
  }
  .row2 a {
    color: var(--ink);
    white-space: nowrap;
    text-decoration-thickness: 1px;
    text-underline-offset: 2px;
  }
  .row2 a:hover {
    color: var(--accent);
  }
</style>
