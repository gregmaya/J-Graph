<script lang="ts">
  import { onMount } from 'svelte';
  import { store } from '../lib/state.svelte';
  import { Viewport, attachPanZoom } from '../lib/viewport.svelte';
  import { inkOn } from '../lib/colour';
  import { svgStyle } from '../lib/nodeStyle';
  import { floorOf, floorRect, imageOf, type Project, type Comparison, type GNode } from '../lib/graph';

  let {
    a,
    b,
    comparison,
    nodeColour,
    svgEl = $bindable(),
  }: { a: Project; b: Project; comparison: Comparison; nodeColour: (id: string) => string; svgEl?: SVGSVGElement } = $props();

  const vp = new Viewport();
  let size = $state({ w: 600, h: 400 });
  const unit = $derived(store.exportPx ? Math.max(vp.w, vp.h) / store.exportPx : Math.max(vp.w / size.w, vp.h / size.h));
  const floorId = $derived(store.currentFloor());
  const floor = $derived(b.floors.find((f) => f.id === floorId));
  const img = $derived(imageOf(b, floor));
  const rect = $derived(floorRect(b, floor));
  const clipId = `cmpcrop-${Math.random().toString(36).slice(2, 8)}`;
  const here = (n: GNode | undefined) => !!n && floorOf(b, n) === floorId;
  const pos = $derived(new Map([...a.nodes, ...b.nodes].map((n) => [n.id, n])));
  // stubs for links that leave this floor, fanned out per space
  const stubs = $derived.by(() => {
    const per = new Map<string, { to: GNode; key: string }[]>();
    for (const l of b.links) {
      if (l.kind !== 'access') continue;
      const p = pos.get(l.a);
      const q = pos.get(l.b);
      if (!p || !q || here(p) === here(q)) continue;
      const from = here(p) ? p : q;
      per.set(from.id, [...(per.get(from.id) ?? []), { to: here(p) ? q : p, key: l.a + '|' + l.b }]);
    }
    const out: { from: GNode; to: GNode; key: string; ang: number; n: number }[] = [];
    for (const [id, list] of per)
      list.forEach((x, k) => out.push({ from: pos.get(id)!, to: x.to, key: x.key, ang: -Math.PI / 2 + (k - (list.length - 1) / 2) * 0.7, n: list.length }));
    return out;
  });
  const removedIds = $derived(new Set(comparison.rows.filter((r) => r.status === 'removed').map((r) => r.id)));
  const selectedSet = $derived(new Set(store.selected));

  export function fit() {
    const all = [...a.nodes, ...b.nodes].filter(here);
    const xs = all.map((n) => n.x);
    const ys = all.map((n) => n.y);
    if (rect) xs.push(rect.x, rect.x + rect.w), ys.push(rect.y, rect.y + rect.h);
    if (!xs.length) return vp.set(0, 0, 1000, 700);
    vp.fit(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), rect ? Math.max(rect.w, rect.h) * 0.03 : 60);
  }
  $effect(() => {
    void a;
    void b;
    void floorId;
    fit();
  });

  onMount(() => {
    const ro = new ResizeObserver(([e]) => {
      if (e.contentRect.width > 0) size = { w: e.contentRect.width, h: e.contentRect.height };
    });
    ro.observe(svgEl!);
    const off = attachPanZoom(svgEl!, vp, (e) => e.target instanceof Element && e.target.hasAttribute('data-bg'));
    return () => {
      ro.disconnect();
      off();
    };
  });
</script>

<svg bind:this={svgEl} class="view" viewBox={vp.viewBox} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Plan: changes between scenarios">
  {@html `<style>${svgStyle}</style>`}
  <rect role="presentation" data-bg data-ui x="-100000" y="-100000" width="200000" height="200000" fill="#fff" onpointerdown={() => (store.selected = [])} />
  {#if img && rect && b.settings.planVisible}
    <defs><clipPath id={clipId}><rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} /></clipPath></defs>
    <image href={img.image} x="0" y="0" width={img.width} height={img.height} opacity={b.settings.planOpacity} clip-path={`url(#${clipId})`} pointer-events="none" />
  {/if}
  {#each b.links.filter((l) => l.kind === 'access') as l (l.a + '|' + l.b)}
    {@const p = pos.get(l.a)}
    {@const q = pos.get(l.b)}
    {#if p && q && here(p) && here(q)}
      {@const added = comparison.linksAdded.some(([x, y]) => (x === l.a && y === l.b) || (x === l.b && y === l.a))}
      <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={added ? '#e07a1f' : '#111'} stroke-width={(added ? 3 : 1.1) * unit} />
    {/if}
  {/each}
  <!-- stairs and lifts that leave this floor, as in the editor -->
  {#each stubs as st (st.key)}
    {@const len = (30 + 4 * st.n) * unit}
    {@const ex = st.from.x + Math.cos(st.ang) * len}
    {@const ey = st.from.y + Math.sin(st.ang) * len}
    {@const left = Math.cos(st.ang) < -0.2}
    <line x1={st.from.x} y1={st.from.y} x2={ex} y2={ey} stroke="#111" stroke-width={1.4 * unit} />
    <circle cx={ex} cy={ey} r={3 * unit} fill="#111" />
    <text x={ex + (left ? -5 : 5) * unit} y={ey} text-anchor={left ? 'end' : 'start'} font-size={9 * unit} dominant-baseline="central" fill="#111" paint-order="stroke" stroke="#fff" stroke-width={3 * unit}
      >↕ {b.floors.find((f) => f.id === floorOf(b, st.to))?.name} · {st.to.label}</text
    >
  {/each}
  {#each comparison.linksRemoved as [x, y] (x + '|' + y)}
    {@const p = pos.get(x)}
    {@const q = pos.get(y)}
    {#if p && q && here(p) && here(q)}
      <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#3b6ea5" stroke-width={2 * unit} stroke-dasharray={`${5 * unit} ${4 * unit}`} />
    {/if}
  {/each}
  {#each [...b.nodes, ...a.nodes.filter((n) => removedIds.has(n.id))].filter(here) as n (n.id)}
    {@const removed = removedIds.has(n.id)}
    {@const fill = n.exterior ? '#111111' : removed ? '#ffffff' : nodeColour(n.id)}
    <g
      class="nd"
      role="button"
      tabindex="-1"
      aria-label={n.label}
      onpointerdown={(e) => {
        e.stopPropagation();
        store.select(n.id, e.shiftKey || e.metaKey || e.ctrlKey);
      }}
      onpointerenter={() => (store.hovered = n.id)}
      onpointerleave={() => (store.hovered = null)}
    >
      {#if selectedSet.has(n.id) || store.hovered === n.id}
        <circle data-ui cx={n.x} cy={n.y} r={16 * unit} fill="#e07a1f" opacity={selectedSet.has(n.id) ? 0.9 : 0.35} />
      {/if}
      <circle cx={n.x} cy={n.y} r={11 * unit} fill={fill} stroke="#111" stroke-width={1.1 * unit} stroke-dasharray={removed ? `${3 * unit} ${2 * unit}` : 'none'} />
      <text class="lbl" x={n.x} y={n.y} font-size={(n.label.length > 2 ? 8 : 10) * unit} fill={inkOn(fill)}>{n.label}</text>
    </g>
  {/each}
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
  }
  .nd {
    cursor: pointer;
  }
</style>
