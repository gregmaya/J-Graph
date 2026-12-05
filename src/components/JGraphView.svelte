<script lang="ts">
  import { onMount } from 'svelte';
  import { store } from '../lib/state.svelte';
  import { Viewport, attachPanZoom, toSvg } from '../lib/viewport.svelte';
  import { colourScale, nodeFill, svgStyle } from '../lib/nodeStyle';
  import { inkOn } from '../lib/colour';
  import { jGeometry, arc, ROW_GAP } from '../lib/jgraphGeometry';
  import type { Analysis, JLayout, Project, Visibility } from '../lib/graph';

  interface Source {
    project: Project;
    analysis: Analysis;
    layout: JLayout;
    visibility: Visibility;
  }

  let {
    svgEl = $bindable(),
    source,
    frame,
    nodeColour,
    label = 'Justified graph',
  }: {
    svgEl?: SVGSVGElement;
    /** Draw this graph instead of the store's (used by the comparison). */
    source?: Source;
    /** Shared drawing size, so two J-graphs are drawn at the same scale. */
    frame?: { width: number; height: number };
    /** Override the node fill (e.g. change between scenarios). */
    nodeColour?: (id: string) => string;
    label?: string;
  } = $props();

  const vp = new Viewport();
  const p = $derived(source?.project ?? store.project);
  const a = $derived(source?.analysis ?? store.analysis);
  const vis = $derived(source?.visibility ?? store.visibility);
  const geo = $derived(jGeometry(source?.layout ?? store.layout));
  const scale = $derived(colourScale(p, a));
  const selectedSet = $derived(new Set(store.selected));
  const originSet = $derived(new Set(a.origins));
  const r = 12;

  export function fit() {
    const w = frame?.width ?? geo.width;
    const h = frame?.height ?? geo.height;
    // centre this graph in the (possibly shared) frame; origins stay on the same baseline
    const x0 = (geo.width - w) / 2;
    const y0 = geo.height - h;
    vp.fit(x0 - 30, y0 - ROW_GAP * 0.4, x0 + w, y0 + h, 46);
    const minW = Math.max(vp.w, 520);
    const minH = Math.max(vp.h, 380);
    vp.set(vp.x - (minW - vp.w) / 2, vp.y - (minH - vp.h), minW, minH);
  }
  export function zoom(f: number) {
    vp.zoomCentre(f);
  }

  let lastShape = '';
  $effect(() => {
    const shape = `${geo.width}x${geo.height}:${frame?.width}x${frame?.height}`;
    if (shape !== lastShape) {
      lastShape = shape;
      fit();
    }
  });

  onMount(() =>
    attachPanZoom(svgEl!, vp, (e) => e.target instanceof Element && e.target.hasAttribute('data-bg') && !e.shiftKey),
  );

  function nodeDown(e: PointerEvent, id: string) {
    e.stopPropagation();
    if (store.pickOrigins && !source) store.toggleOrigin(id);
    else if (!source && !store.readonly && (store.mode === 'link' || store.mode === 'visual'))
      // the J-graph shows every floor, so it is a quick place to link floors
      store.clickLink(id, store.mode === 'visual' ? 'visual' : 'access');
    else store.select(id, e.shiftKey || e.metaKey || e.ctrlKey);
  }

  function tag(id: string) {
    const m = a.nodes.get(id);
    if (!m) return '';
    return p.settings.visualLayer ? `${m.type}${vis.count.get(id)}` : m.type;
  }

  // background: click clears the selection; shift-drag draws a selection box
  let bgDown: { x: number; y: number } | null = null;
  let box = $state<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  function bgPointerDown(e: PointerEvent) {
    bgDown = { x: e.clientX, y: e.clientY };
    if (e.shiftKey) {
      const pt = toSvg(svgEl!, e.clientX, e.clientY);
      box = { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y };
      svgEl!.setPointerCapture(e.pointerId);
    }
  }
  function move(e: PointerEvent) {
    if (!box) return;
    const pt = toSvg(svgEl!, e.clientX, e.clientY);
    box.x1 = pt.x;
    box.y1 = pt.y;
  }
  function up(e: PointerEvent) {
    if (box) {
      const [x0, x1] = [Math.min(box.x0, box.x1), Math.max(box.x0, box.x1)];
      const [y0, y1] = [Math.min(box.y0, box.y1), Math.max(box.y0, box.y1)];
      const ids = [...geo.pos].filter(([, q]) => q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1).map(([id]) => id);
      if (Math.abs(x1 - x0) > 3 || Math.abs(y1 - y0) > 3) store.selectMany(ids, true);
      box = null;
      bgDown = null;
      return;
    }
    if (bgDown && Math.hypot(e.clientX - bgDown.x, e.clientY - bgDown.y) < 4) {
      store.selected = [];
      store.selectedLink = null;
    }
    bgDown = null;
  }
</script>

<svg
  bind:this={svgEl}
  class="view"
  class:picking={store.pickOrigins && !source}
  viewBox={vp.viewBox}
  preserveAspectRatio="xMidYMid meet"
  onpointermove={move}
  onpointerup={up}
  role="application"
  aria-label={label}
>
  {@html `<style>${svgStyle}</style>`}
  <rect role="presentation" data-bg data-ui x="-100000" y="-100000" width="200000" height="200000" fill="#fff" onpointerdown={bgPointerDown} />

  <!-- depth axis -->
  <g fill="#888" font-size="9">
    {#each geo.rowsY as y, d (d)}
      <line x1="-14" x2={geo.width + 14} y1={y} y2={y} stroke="#eee" stroke-width="1" />
      <text x="-22" {y} text-anchor="end" dominant-baseline="central">{d}</text>
    {/each}
    {#if geo.unreachableY !== null}
      <text x="-22" y={geo.unreachableY} text-anchor="end" dominant-baseline="central">–</text>
    {/if}
  </g>

  <g>
    {#each p.links as l (l.kind + l.a + '|' + l.b)}
      {@const pa = geo.pos.get(l.a)}
      {@const pb = geo.pos.get(l.b)}
      {#if pa && pb}
        {@const faded = a.nodes.get(l.a)?.depth === null || a.nodes.get(l.b)?.depth === null}
        {#if l.kind === 'access'}
          {#if pa.row === pb.row}
            <path d={arc(pa, pb)} class="acc" class:faded stroke-width="1.1" />
          {:else}
            <line x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} class="acc" class:faded stroke-width="1.1" />
          {/if}
        {:else if p.settings.visualLayer}
          <path d={arc(pa, pb, 0.25)} class="vis" class:faded stroke-width="1.5" />
        {/if}
      {/if}
    {/each}
  </g>

  <g>
    {#each p.nodes as n (n.id)}
      {@const pos = geo.pos.get(n.id)}
      {#if pos}
        {@const fill = n.exterior ? '#111111' : nodeColour ? nodeColour(n.id) : nodeFill(p, a, scale, n.id)}
        {@const unreachable = a.nodes.get(n.id)?.depth === null}
        {@const sel = selectedSet.has(n.id)}
        <g
          data-id={n.id}
          class="nd"
          class:faded={unreachable}
          role="button"
          tabindex="-1"
          aria-label={n.label}
          onpointerdown={(e) => nodeDown(e, n.id)}
          onpointerenter={() => (store.hovered = n.id)}
          onpointerleave={() => (store.hovered = null)}
        >
          <title>{n.name ? `${n.label} · ${n.name}` : n.label}</title>
          {#if sel || store.hovered === n.id}
            <circle data-ui cx={pos.x} cy={pos.y} r={r + 6} fill="#e07a1f" opacity={sel ? 0.9 : 0.35} />
          {/if}
          {#if !source && store.linkStart?.id === n.id && (store.mode === 'link' || store.mode === 'visual')}
            <circle data-ui cx={pos.x} cy={pos.y} r={r + 7} fill="none" stroke="#e07a1f" stroke-width="2.5" stroke-dasharray="4 3" />
          {/if}
          {#if originSet.has(n.id)}
            <circle class="origin-ring" cx={pos.x} cy={pos.y} r={r + 4} stroke-width="2" />
          {/if}
          {#if p.settings.visualLayer && p.settings.countSelf}
            <circle class="halo" cx={pos.x} cy={pos.y} r={r + 3.5} stroke-width="1.2" />
          {/if}
          <circle class="node" cx={pos.x} cy={pos.y} {r} fill={unreachable ? '#e8e8e8' : fill} stroke-width="1.1" />
          <text class="lbl" x={pos.x} y={pos.y} font-size={n.label.length > 2 ? 8 : 10} fill={unreachable ? '#000' : inkOn(fill)}>{n.label}</text>
          <text class="type" x={pos.x + r + 2} y={pos.y - r + 1} font-size="9">{tag(n.id)}</text>
        </g>
      {/if}
    {/each}
  </g>

  {#if box}
    <rect
      data-ui
      x={Math.min(box.x0, box.x1)}
      y={Math.min(box.y0, box.y1)}
      width={Math.abs(box.x1 - box.x0)}
      height={Math.abs(box.y1 - box.y0)}
      fill="#e07a1f22"
      stroke="#e07a1f"
      stroke-dasharray="4 3"
      pointer-events="none"
    />
  {/if}
</svg>

<style>
  /* clicking a space focuses it; the selection ring already shows it, so no browser outline */
  .nd:focus,
  .nd:focus-visible,
  :global(.goto:focus) {
    outline: none;
  }
  .view {
    width: 100%;
    height: 100%;
    display: block;
    touch-action: none;
    user-select: none;
    background: #fff;
  }
  .nd {
    cursor: pointer;
  }
  .picking .nd {
    cursor: cell;
  }
</style>
