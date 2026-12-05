<script lang="ts">
  import { onMount } from 'svelte';
  import { store, sameLink } from '../lib/state.svelte';
  import { Viewport, attachPanZoom, toSvg } from '../lib/viewport.svelte';
  import { colourScale, nodeFill, svgStyle } from '../lib/nodeStyle';
  import { inkOn } from '../lib/colour';
  import type { GLink } from '../lib/graph';

  let { svgEl = $bindable() }: { svgEl?: SVGSVGElement } = $props();

  const vp = new Viewport();
  const p = $derived(store.project);
  const nodeById = $derived(new Map(p.nodes.map((n) => [n.id, n])));
  const scale = $derived(colourScale(p, store.analysis));
  // constant on-screen size: one unit = one screen pixel at the current zoom
  let box = $state({ w: 600, h: 400 });
  const unit = $derived(Math.max(vp.w / box.w, vp.h / box.h));
  const r = $derived(11 * unit);
  const accessLinks = $derived(p.links.filter((l) => l.kind === 'access'));
  const visualLinks = $derived(p.settings.visualLayer ? p.links.filter((l) => l.kind === 'visual') : []);
  const selectedSet = $derived(new Set(store.selected));

  let drag: { id: string; dx: number; dy: number; moved: boolean } | null = null;
  let linking = $state<{ from: string; x: number; y: number } | null>(null);
  let bgDown: { x: number; y: number } | null = null;
  let sbox = $state<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  export function fit() {
    // fit the plan and every space (spaces such as the exterior may sit off the image)
    const xs = p.nodes.map((n) => n.x);
    const ys = p.nodes.map((n) => n.y);
    if (p.plan) xs.push(0, p.plan.width), ys.push(0, p.plan.height);
    if (!xs.length) return vp.set(0, 0, 1000, 700);
    const pad = p.plan ? Math.max(p.plan.width, p.plan.height) * 0.03 : 60;
    vp.fit(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), pad);
  }
  export function zoom(f: number) {
    vp.zoomCentre(f);
  }

  // refit when the plan image changes or a different project loads
  let lastKey = '';
  $effect(() => {
    const key = `${p.plan?.image.length ?? 0}:${p.plan?.width ?? 0}:${p.name}:${p.nodes.length === 0}`;
    if (key !== lastKey) {
      lastKey = key;
      fit();
    }
  });

  onMount(() => {
    const ro = new ResizeObserver(([e]) => {
      if (e.contentRect.width > 0) box = { w: e.contentRect.width, h: e.contentRect.height };
    });
    ro.observe(svgEl!);
    const off = attachPanZoom(svgEl!, vp, (e) => isBg(e.target) && !e.shiftKey && (store.mode !== 'add' || e.button === 1));
    return () => {
      ro.disconnect();
      off();
    };
  });

  const isBg = (el: EventTarget | null) => el instanceof Element && el.hasAttribute('data-bg');

  function nodeDown(e: PointerEvent, id: string) {
    e.stopPropagation();
    if (store.pickOrigins) {
      store.toggleOrigin(id);
      return;
    }
    if (!store.readonly && (store.mode === 'link' || store.mode === 'visual')) {
      const pt = toSvg(svgEl!, e.clientX, e.clientY);
      linking = { from: id, ...pt };
      svgEl!.setPointerCapture(e.pointerId);
      return;
    }
    store.select(id, e.shiftKey || e.metaKey || e.ctrlKey);
    if (store.readonly || store.mode !== 'select') return;
    const n = nodeById.get(id)!;
    const pt = toSvg(svgEl!, e.clientX, e.clientY);
    store.checkpoint();
    drag = { id, dx: n.x - pt.x, dy: n.y - pt.y, moved: false };
    svgEl!.setPointerCapture(e.pointerId);
  }

  function move(e: PointerEvent) {
    if (sbox) {
      const pt = toSvg(svgEl!, e.clientX, e.clientY);
      sbox.x1 = pt.x;
      sbox.y1 = pt.y;
      return;
    }
    if (drag) {
      const pt = toSvg(svgEl!, e.clientX, e.clientY);
      const n = store.project.nodes.find((x) => x.id === drag!.id);
      if (n) {
        n.x = Math.round(pt.x + drag.dx);
        n.y = Math.round(pt.y + drag.dy);
        drag.moved = true;
      }
    } else if (linking) {
      const pt = toSvg(svgEl!, e.clientX, e.clientY);
      linking.x = pt.x;
      linking.y = pt.y;
    }
  }

  function up(e: PointerEvent) {
    if (sbox) {
      const [x0, x1] = [Math.min(sbox.x0, sbox.x1), Math.max(sbox.x0, sbox.x1)];
      const [y0, y1] = [Math.min(sbox.y0, sbox.y1), Math.max(sbox.y0, sbox.y1)];
      if (x1 - x0 > 2 * unit || y1 - y0 > 2 * unit) {
        const ids = store.project.nodes.filter((n) => n.x >= x0 && n.x <= x1 && n.y >= y0 && n.y <= y1).map((n) => n.id);
        store.selectMany(ids, true);
      }
      sbox = null;
      bgDown = null;
      return;
    }
    if (drag) {
      if (!drag.moved) store.discardCheckpoint();
      drag = null;
    }
    if (linking) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const target = el?.closest('[data-id]')?.getAttribute('data-id');
      if (target && target !== linking.from) store.addLink(linking.from, target, store.mode === 'visual' ? 'visual' : 'access');
      linking = null;
    }
    if (bgDown) {
      const moved = Math.hypot(e.clientX - bgDown.x, e.clientY - bgDown.y) > 4;
      if (!moved) {
        if (store.mode === 'add' && !store.readonly && !store.pickOrigins) {
          const pt = toSvg(svgEl!, e.clientX, e.clientY);
          store.addNode(Math.round(pt.x), Math.round(pt.y));
        } else {
          store.selected = [];
          store.selectedLink = null;
        }
      }
      bgDown = null;
    }
  }

  function bgPointerDown(e: PointerEvent) {
    bgDown = { x: e.clientX, y: e.clientY };
    if (e.shiftKey && !store.pickOrigins) {
      const pt = toSvg(svgEl!, e.clientX, e.clientY);
      sbox = { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y };
      svgEl!.setPointerCapture(e.pointerId);
    }
  }

  function linkDown(e: PointerEvent, l: GLink) {
    if (store.readonly || store.pickOrigins) return;
    e.stopPropagation();
    store.selected = [];
    store.selectedLink = l;
  }

  function curve(a: { x: number; y: number }, b: { x: number; y: number }, bend = 0.18) {
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    return `M${a.x},${a.y} Q${mx - dy * bend},${my + dx * bend} ${b.x},${b.y}`;
  }
</script>

<svg
  bind:this={svgEl}
  class="view"
  class:adding={store.mode === 'add' && !store.readonly}
  viewBox={vp.viewBox}
  preserveAspectRatio="xMidYMid meet"
  onpointermove={move}
  onpointerup={up}
  role="application"
  aria-label="Plan view"
>
  {@html `<style>${svgStyle}</style>`}
  <rect role="presentation" data-bg data-ui x="-100000" y="-100000" width="200000" height="200000" fill="#fff" onpointerdown={bgPointerDown} />
  {#if p.plan && p.settings.planVisible}
    <image
      href={p.plan.image}
      x="0"
      y="0"
      width={p.plan.width}
      height={p.plan.height}
      opacity={p.settings.planOpacity}
      pointer-events="none"
    />
  {/if}

  <g>
    {#each accessLinks as l (l.a + '|' + l.b)}
      {@const a = nodeById.get(l.a)}
      {@const b = nodeById.get(l.b)}
      {#if a && b}
        {@const sel = store.selectedLink && sameLink(store.selectedLink, l)}
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} class="acc" stroke-width={(sel ? 3 : 1.2) * unit} stroke={sel ? '#e07a1f' : '#111'} />
        <line role="presentation" data-ui x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" stroke-width={10 * unit} onpointerdown={(e) => linkDown(e, l)} />
      {/if}
    {/each}
    {#each visualLinks as l (l.a + '|' + l.b + 'v')}
      {@const a = nodeById.get(l.a)}
      {@const b = nodeById.get(l.b)}
      {#if a && b}
        {@const sel = store.selectedLink && sameLink(store.selectedLink, l)}
        <path d={curve(a, b)} class="vis" stroke-width={(sel ? 2.6 : 1.6) * unit} stroke={sel ? '#e07a1f' : '#111'} />
        <path role="presentation" data-ui d={curve(a, b)} fill="none" stroke="transparent" stroke-width={10 * unit} onpointerdown={(e) => linkDown(e, l)} />
      {/if}
    {/each}
  </g>

  {#if linking}
    {@const a = nodeById.get(linking.from)}
    {#if a}
      <line data-ui x1={a.x} y1={a.y} x2={linking.x} y2={linking.y} stroke="#e07a1f" stroke-width={1.5 * unit} stroke-dasharray={store.mode === 'visual' ? `${2 * unit} ${4 * unit}` : 'none'} pointer-events="none" />
    {/if}
  {/if}

  <g>
    {#each p.nodes as n (n.id)}
      {@const fill = nodeFill(p, store.analysis, scale, n.id)}
      {@const sel = selectedSet.has(n.id)}
      <g
        data-id={n.id}
        class="nd"
        role="button"
        tabindex="-1"
        aria-label={n.label}
        onpointerdown={(e) => nodeDown(e, n.id)}
        onpointerenter={() => (store.hovered = n.id)}
        onpointerleave={() => (store.hovered = null)}
      >
        {#if sel || store.hovered === n.id}
          <circle data-ui cx={n.x} cy={n.y} r={r + 5 * unit} fill={sel ? '#e07a1f' : '#e07a1f55'} opacity={sel ? 0.9 : 0.6} />
        {/if}
        {#if p.settings.visualLayer && p.settings.countSelf}
          <circle class="halo" cx={n.x} cy={n.y} r={r + 3.5 * unit} stroke-width={1.2 * unit} stroke-dasharray={`${1.2 * unit} ${2.6 * unit}`} />
        {/if}
        <circle class="node" cx={n.x} cy={n.y} r={r} fill={fill} stroke-width={1.1 * unit} />
        <text class="lbl" x={n.x} y={n.y} font-size={(n.label.length > 2 ? 8 : 10) * unit} fill={inkOn(fill)}>{n.label}</text>
      </g>
    {/each}
  </g>
  {#if sbox}
    <rect
      data-ui
      x={Math.min(sbox.x0, sbox.x1)}
      y={Math.min(sbox.y0, sbox.y1)}
      width={Math.abs(sbox.x1 - sbox.x0)}
      height={Math.abs(sbox.y1 - sbox.y0)}
      fill="#e07a1f22"
      stroke="#e07a1f"
      stroke-width={unit}
      stroke-dasharray={`${4 * unit} ${3 * unit}`}
      pointer-events="none"
    />
  {/if}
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
  .adding {
    cursor: crosshair;
  }
  .nd {
    cursor: pointer;
  }
</style>
