<script lang="ts">
  import { onMount } from 'svelte';
  import { store, sameLink } from '../lib/state.svelte';
  import { Viewport, attachPanZoom, toSvg } from '../lib/viewport.svelte';
  import { colourScale, nodeFill, svgStyle } from '../lib/nodeStyle';
  import { inkOn } from '../lib/colour';
  import { t } from '../lib/strings';
  import { floorOf, floorRect, imageOf, type Crop, type GLink, type GNode } from '../lib/graph';

  let { svgEl = $bindable() }: { svgEl?: SVGSVGElement } = $props();

  const vp = new Viewport();
  const p = $derived(store.project);
  const nodeById = $derived(new Map(p.nodes.map((n) => [n.id, n])));
  const floorId = $derived(store.currentFloor());
  const floor = $derived(p.floors.find((f) => f.id === floorId));
  const img = $derived(imageOf(p, floor));
  const rect = $derived(floorRect(p, floor));
  const cropping = $derived(store.cropping === floorId && !!img);
  const here = $derived(p.nodes.filter((n) => floorOf(p, n) === floorId));
  const isHere = (n: GNode | undefined) => !!n && floorOf(p, n) === floorId;
  const floorName = (n: GNode) => p.floors.find((f) => f.id === floorOf(p, n))?.name ?? '';
  const clipId = `crop-${Math.random().toString(36).slice(2, 8)}`;
  const scale = $derived(colourScale(p, store.analysis));
  // constant on-screen size: one unit = one screen pixel at the current zoom
  let box = $state({ w: 600, h: 400 });
  const unit = $derived(store.exportPx ? Math.max(vp.w, vp.h) / store.exportPx : Math.max(vp.w / box.w, vp.h / box.h));
  /** Large graphs (over 50 spaces) get small dots, labelled on hover or selection, so the plan shows through. */
  const small = $derived(p.nodes.length > 50);
  const r = $derived((small ? 6 : 11) * unit);
  const accessLinks = $derived(p.links.filter((l) => l.kind === 'access'));
  const visualLinks = $derived(p.settings.visualLayer ? p.links.filter((l) => l.kind === 'visual') : []);
  const selectedSet = $derived(new Set(store.selected));

  let drag: { id: string; dx: number; dy: number; moved: boolean } | null = null;
  let linking = $state<{ from: string; x: number; y: number; cx: number; cy: number } | null>(null);
  let pointer = $state<{ x: number; y: number } | null>(null);
  const linkKind = $derived(store.mode === 'visual' ? 'visual' : 'access');
  const pending = $derived(
    store.linkStart && (store.mode === 'link' || store.mode === 'visual') && store.linkStart.kind === linkKind ? store.linkStart : null,
  );
  let bgDown: { x: number; y: number } | null = null;
  let sbox = $state<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  export function fit() {
    // fit the plan and every space (spaces such as the exterior may sit off the image)
    const xs = here.map((n) => n.x);
    const ys = here.map((n) => n.y);
    const r0 = cropping && img ? { x: 0, y: 0, w: img.width, h: img.height } : rect;
    if (r0) xs.push(r0.x, r0.x + r0.w), ys.push(r0.y, r0.y + r0.h);
    if (!xs.length) return vp.set(0, 0, 1000, 700);
    const pad = r0 ? Math.max(r0.w, r0.h) * 0.03 : 60;
    vp.fit(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), pad);
  }
  export function zoom(f: number) {
    vp.zoomCentre(f);
  }

  // refit when the plan image changes or a different project loads
  let lastKey = '';
  $effect(() => {
    const key = `${floorId}:${img?.id ?? ''}:${JSON.stringify(floor?.crop ?? null)}:${cropping}:${p.name}:${here.length === 0}`;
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
      linking = { from: id, ...pt, cx: e.clientX, cy: e.clientY };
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
    if (cropMove(e)) return;
    if (pending) pointer = toSvg(svgEl!, e.clientX, e.clientY);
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
    if (cropDrag) {
      cropDrag = null;
      return;
    }
    if (sbox) {
      const [x0, x1] = [Math.min(sbox.x0, sbox.x1), Math.max(sbox.x0, sbox.x1)];
      const [y0, y1] = [Math.min(sbox.y0, sbox.y1), Math.max(sbox.y0, sbox.y1)];
      if (x1 - x0 > 2 * unit || y1 - y0 > 2 * unit) {
        const ids = here.filter((n) => n.x >= x0 && n.x <= x1 && n.y >= y0 && n.y <= y1).map((n) => n.id);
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
      const moved = Math.hypot(e.clientX - linking.cx, e.clientY - linking.cy) > 4;
      if (!moved) {
        // a click: start a link, or finish one started earlier (maybe on another floor)
        store.clickLink(linking.from, linkKind);
      } else {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const target = el?.closest('[data-id]')?.getAttribute('data-id');
        if (target && target !== linking.from) store.addLink(linking.from, target, linkKind);
        store.linkStart = null;
      }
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

  // --- crop editing ---------------------------------------------------------------
  let cropDrag: { mode: 'move' | 'nw' | 'ne' | 'sw' | 'se'; start: { x: number; y: number }; c0: Crop } | null = null;
  function cropDown(e: PointerEvent, mode: 'move' | 'nw' | 'ne' | 'sw' | 'se') {
    e.stopPropagation();
    if (!store.cropDraft) return;
    cropDrag = { mode, start: toSvg(svgEl!, e.clientX, e.clientY), c0: { ...store.cropDraft } };
    svgEl!.setPointerCapture(e.pointerId);
  }
  function cropMove(e: PointerEvent) {
    if (!cropDrag || !img) return false;
    const pt = toSvg(svgEl!, e.clientX, e.clientY);
    const dx = pt.x - cropDrag.start.x;
    const dy = pt.y - cropDrag.start.y;
    const c = { ...cropDrag.c0 };
    const m = cropDrag.mode;
    if (m === 'move') {
      c.x = Math.max(0, Math.min(img.width - c.w, c.x + dx));
      c.y = Math.max(0, Math.min(img.height - c.h, c.y + dy));
    } else {
      let [x0, y0, x1, y1] = [c.x, c.y, c.x + c.w, c.y + c.h];
      if (m.includes('w')) x0 += dx;
      if (m.includes('e')) x1 += dx;
      if (m.includes('n')) y0 += dy;
      if (m.includes('s')) y1 += dy;
      x0 = Math.max(0, Math.min(x0, x1 - 10));
      y0 = Math.max(0, Math.min(y0, y1 - 10));
      x1 = Math.min(img.width, Math.max(x1, x0 + 10));
      y1 = Math.min(img.height, Math.max(y1, y0 + 10));
      Object.assign(c, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    }
    store.cropDraft = c;
    return true;
  }

  // links that leave this floor, fanned out per space so several stairs from one space don't overlap
  const stubSlots = $derived.by(() => {
    const per = new Map<string, string[]>();
    for (const l of [...accessLinks, ...visualLinks]) {
      const a = nodeById.get(l.a);
      const b = nodeById.get(l.b);
      if (!a || !b || isHere(a) === isHere(b)) continue;
      const from = isHere(a) ? a.id : b.id;
      per.set(from, [...(per.get(from) ?? []), l.kind + l.a + '|' + l.b]);
    }
    return per;
  });
  /** A short labelled stub for a link that leaves this floor (a stair or lift). */
  function stub(n: GNode, key: string) {
    const keys = stubSlots.get(n.id) ?? [key];
    const k = keys.indexOf(key);
    const ang = -Math.PI / 2 + (k - (keys.length - 1) / 2) * 0.7;
    const len = (30 + 4 * keys.length) * unit;
    return { x: n.x + Math.cos(ang) * len, y: n.y + Math.sin(ang) * len, left: Math.cos(ang) < -0.2 };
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
  {#if img && rect && (p.settings.planVisible || cropping)}
    <defs>
      <clipPath id={clipId}><rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} /></clipPath>
    </defs>
    <image
      href={img.image}
      x="0"
      y="0"
      width={img.width}
      height={img.height}
      opacity={cropping ? 0.3 : p.settings.planOpacity}
      clip-path={cropping ? undefined : `url(#${clipId})`}
      pointer-events="none"
    />
  {/if}
  {#if cropping && img && store.cropDraft}
    {@const c = store.cropDraft}
    <g data-ui>
      <clipPath id={clipId + 'd'}><rect x={c.x} y={c.y} width={c.w} height={c.h} /></clipPath>
      <image href={img.image} x="0" y="0" width={img.width} height={img.height} opacity="0.9" pointer-events="none" clip-path={`url(#${clipId}d)`} />
      <rect role="presentation" x={c.x} y={c.y} width={c.w} height={c.h} fill="transparent" stroke="#e07a1f" stroke-width={2 * unit}
        style="cursor: move" onpointerdown={(e) => cropDown(e, 'move')} />
      {#each [['nw', c.x, c.y], ['ne', c.x + c.w, c.y], ['sw', c.x, c.y + c.h], ['se', c.x + c.w, c.y + c.h]] as [m, hx, hy] (m)}
        <rect role="presentation" class="handle" data-handle={m} x={+hx - 6 * unit} y={+hy - 6 * unit} width={12 * unit} height={12 * unit}
          fill="#fff" stroke="#e07a1f" stroke-width={2 * unit} style={`cursor: ${m}-resize`}
          onpointerdown={(e) => cropDown(e, m as 'nw')} />
      {/each}
    </g>
  {/if}

  <g>
    {#each accessLinks as l (l.a + '|' + l.b)}
      {@const a = nodeById.get(l.a)}
      {@const b = nodeById.get(l.b)}
      {#if a && b && isHere(a) !== isHere(b)}
        {@const from = isHere(a) ? a : b}
        {@const to = isHere(a) ? b : a}
        {@const e = stub(from, l.kind + l.a + '|' + l.b)}
        {@const sel = store.selectedLink && sameLink(store.selectedLink, l)}
        <g class="vert" role="presentation" onpointerdown={(ev) => linkDown(ev, l)}>
          <line x1={from.x} y1={from.y} x2={e.x} y2={e.y} stroke={sel ? '#e07a1f' : '#111'} stroke-width={(sel ? 3 : 1.4) * unit} />
          <circle cx={e.x} cy={e.y} r={3 * unit} fill="#111" />
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <text role="link" tabindex="-1" class="goto" onpointerdown={(ev) => { ev.stopPropagation(); store.goTo(to.id); }} aria-label={t.goToSpace(to.label, floorName(to))} x={e.x + (e.left ? -5 : 5) * unit} y={e.y} text-anchor={e.left ? 'end' : 'start'} font-size={9 * unit} dominant-baseline="central" fill="#111" paint-order="stroke" stroke="#fff" stroke-width={3 * unit}>↕ {floorName(to)} · {to.label}</text>
        </g>
      {:else if a && b && isHere(a) && isHere(b)}
        {@const sel = store.selectedLink && sameLink(store.selectedLink, l)}
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} class="acc" stroke-width={(sel ? 3 : 1.2) * unit} stroke={sel ? '#e07a1f' : '#111'} />
        <line role="presentation" data-ui x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" stroke-width={10 * unit} onpointerdown={(e) => linkDown(e, l)} />
      {/if}
    {/each}
    {#each visualLinks as l (l.a + '|' + l.b + 'v')}
      {@const a = nodeById.get(l.a)}
      {@const b = nodeById.get(l.b)}
      {#if a && b && isHere(a) !== isHere(b)}
        {@const from = isHere(a) ? a : b}
        {@const to = isHere(a) ? b : a}
        {@const e = stub(from, l.kind + l.a + '|' + l.b)}
        {@const sel = store.selectedLink && sameLink(store.selectedLink, l)}
        <g class="vert" role="presentation" onpointerdown={(ev) => linkDown(ev, l)}>
          <line x1={from.x} y1={from.y} x2={e.x} y2={e.y} class="vis" stroke={sel ? '#e07a1f' : '#111'} stroke-width={(sel ? 2.6 : 1.6) * unit} stroke-dasharray={`${1.5 * unit} ${3 * unit}`} />
          <circle cx={e.x} cy={e.y} r={3 * unit} fill="#fff" stroke="#111" stroke-width={unit} />
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <text role="link" tabindex="-1" class="goto" onpointerdown={(ev) => { ev.stopPropagation(); store.goTo(to.id); }} aria-label={t.goToSpace(to.label, floorName(to))} x={e.x + (e.left ? -5 : 5) * unit} y={e.y} text-anchor={e.left ? 'end' : 'start'} font-size={9 * unit} dominant-baseline="central" fill="#111" paint-order="stroke" stroke="#fff" stroke-width={3 * unit}>⋯ {floorName(to)} · {to.label}</text>
        </g>
      {:else if a && b && isHere(a) && isHere(b)}
        {@const sel = store.selectedLink && sameLink(store.selectedLink, l)}
        <path d={curve(a, b)} class="vis" stroke-width={(sel ? 2.6 : 1.6) * unit} stroke={sel ? '#e07a1f' : '#111'} />
        <path role="presentation" data-ui d={curve(a, b)} fill="none" stroke="transparent" stroke-width={10 * unit} onpointerdown={(e) => linkDown(e, l)} />
      {/if}
    {/each}
  </g>

  {#if pending && !linking}
    {@const a = nodeById.get(pending.id)}
    {#if a && isHere(a)}
      <circle data-ui cx={a.x} cy={a.y} r={r + 7 * unit} fill="none" stroke="#e07a1f" stroke-width={2.5 * unit} stroke-dasharray={`${4 * unit} ${3 * unit}`} pointer-events="none" />
      {#if pointer}
        <line data-ui x1={a.x} y1={a.y} x2={pointer.x} y2={pointer.y} stroke="#e07a1f" stroke-width={1.5 * unit} stroke-dasharray={`${4 * unit} ${4 * unit}`} pointer-events="none" />
      {/if}
    {/if}
  {/if}
  {#if linking}
    {@const a = nodeById.get(linking.from)}
    {#if a}
      <line data-ui x1={a.x} y1={a.y} x2={linking.x} y2={linking.y} stroke="#e07a1f" stroke-width={1.5 * unit} stroke-dasharray={store.mode === 'visual' ? `${2 * unit} ${4 * unit}` : 'none'} pointer-events="none" />
    {/if}
  {/if}

  <g>
    {#each cropping ? [] : here as n (n.id)}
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
        <title>{n.name ? `${n.label} · ${n.name}` : n.label}</title>
        {#if sel || store.hovered === n.id}
          <circle data-ui cx={n.x} cy={n.y} r={r + 5 * unit} fill={sel ? '#e07a1f' : '#e07a1f55'} opacity={sel ? 0.9 : 0.6} />
        {/if}
        {#if p.settings.visualLayer && p.settings.countSelf}
          <circle class="halo" cx={n.x} cy={n.y} r={r + 3.5 * unit} stroke-width={1.2 * unit} stroke-dasharray={`${1.2 * unit} ${2.6 * unit}`} />
        {/if}
        <circle class="node" cx={n.x} cy={n.y} r={r} fill={fill} stroke-width={1.1 * unit} />
        {#if !small}
          <text class="lbl" x={n.x} y={n.y} font-size={(n.label.length > 2 ? 8 : 10) * unit} fill={inkOn(fill)}>{n.label}</text>
        {/if}
      </g>
    {/each}
  </g>
  {#if small && !cropping}
    <!-- large graphs: labels of the hovered and selected spaces, on top of every dot -->
    <g data-ui pointer-events="none">
      {#each here.filter((n) => selectedSet.has(n.id) || store.hovered === n.id) as n (n.id)}
        <text class="lbl side" x={n.x + r + 6 * unit} y={n.y} font-size={11 * unit} fill="#111" paint-order="stroke" stroke="#fff" stroke-width={3 * unit}>{n.label}{n.name ? ` · ${n.name}` : ''}</text>
      {/each}
    </g>
  {/if}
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
  .adding {
    cursor: crosshair;
  }
  .nd,
  .vert {
    cursor: pointer;
  }
  .goto:hover {
    fill: #e07a1f;
    text-decoration: underline;
  }
</style>
