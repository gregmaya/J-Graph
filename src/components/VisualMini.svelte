<script lang="ts">
  import { store } from '../lib/state.svelte';
  import { jGeometry, arc } from '../lib/jgraphGeometry';
  import { svgStyle } from '../lib/nodeStyle';

  const geo = $derived(jGeometry(store.layout));
  const p = $derived(store.project);
  const vb = $derived(`${-30} ${-50} ${geo.width + 60} ${geo.height + 100}`);
</script>

<svg class="mini" viewBox={vb} preserveAspectRatio="xMidYMid meet" aria-label="All visual relations">
  {@html `<style>${svgStyle}</style>`}
  {#each p.links.filter((l) => l.kind === 'visual') as l (l.a + '|' + l.b)}
    {@const pa = geo.pos.get(l.a)}
    {@const pb = geo.pos.get(l.b)}
    {#if pa && pb}
      <path d={arc(pa, pb, 0.25)} class="vis" stroke-width="2" />
    {/if}
  {/each}
  {#each p.nodes as n (n.id)}
    {@const pos = geo.pos.get(n.id)}
    {#if pos}
      <circle cx={pos.x} cy={pos.y} r="5" fill={n.exterior ? '#111' : '#fff'} stroke="#111" stroke-width="1" />
    {/if}
  {/each}
</svg>

<style>
  .mini {
    width: 100%;
    height: 160px;
    display: block;
    border: 1px solid #ddd;
    background: #fff;
  }
</style>
