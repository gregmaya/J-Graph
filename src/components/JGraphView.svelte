<script lang="ts">
  import { onMount } from 'svelte';
  import { store } from '../lib/state.svelte';
  import { Viewport, attachPanZoom } from '../lib/viewport.svelte';
  import { colourScale, nodeFill, svgStyle } from '../lib/nodeStyle';
  import { inkOn } from '../lib/colour';
  import { jGeometry, arc, ROW_GAP } from '../lib/jgraphGeometry';
  import { t } from '../lib/strings';

  let { svgEl = $bindable() }: { svgEl?: SVGSVGElement } = $props();

  const vp = new Viewport();
  const p = $derived(store.project);
  const a = $derived(store.analysis);
  const geo = $derived(jGeometry(store.layout));
  const scale = $derived(colourScale(p, a));
  const selectedSet = $derived(new Set(store.selected));
  const originSet = $derived(new Set(a.origins));
  const nodeById = $derived(new Map(p.nodes.map((n) => [n.id, n])));
  const r = 12;

  export function fit() {
    vp.fit(-30, -ROW_GAP * 0.4, geo.width, geo.height, 46); // room for the depth axis on the left
    // don't blow small graphs up: keep at least a 520 × 380 window, centred
    const w = Math.max(vp.w, 520);
    const h = Math.max(vp.h, 380);
    vp.set(vp.x - (w - vp.w) / 2, vp.y - (h - vp.h) / 2, w, h);
  }
  export function zoom(f: number) {
    vp.zoomCentre(f);
  }

  let lastShape = '';
  $effect(() => {
    const shape = `${geo.width}x${geo.height}`;
    if (shape !== lastShape) {
      lastShape = shape;
      fit();
    }
  });

  onMount(() => attachPanZoom(svgEl!, vp, (e) => e.target instanceof Element && e.target.hasAttribute('data-bg')));

  function nodeDown(e: PointerEvent, id: string) {
    e.stopPropagation();
    if (store.pickOrigins) store.toggleOrigin(id);
    else store.select(id, e.shiftKey || e.metaKey || e.ctrlKey);
  }

  function tag(id: string) {
    const m = a.nodes.get(id);
    if (!m) return '';
    return p.settings.visualLayer ? `${m.type}${store.visibility.count.get(id)}` : m.type;
  }

  let bgDown: { x: number; y: number } | null = null;
  function bgUp(e: PointerEvent) {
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
  class:picking={store.pickOrigins}
  viewBox={vp.viewBox}
  preserveAspectRatio="xMidYMid meet"
  onpointerup={bgUp}
  role="application"
  aria-label="Justified graph"
>
  {@html `<style>${svgStyle}</style>`}
  <rect role="presentation" data-bg data-ui x="-100000" y="-100000" width="200000" height="200000" fill="#fff" onpointerdown={(e) => (bgDown = { x: e.clientX, y: e.clientY })} />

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
        {@const fill = nodeFill(p, a, scale, n.id)}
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
          {#if sel || store.hovered === n.id}
            <circle data-ui cx={pos.x} cy={pos.y} r={r + 6} fill="#e07a1f" opacity={sel ? 0.9 : 0.35} />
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
</svg>

<style>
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
