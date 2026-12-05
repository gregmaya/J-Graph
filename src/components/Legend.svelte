<script lang="ts">
  import { store } from '../lib/state.svelte';
  import { colourScale } from '../lib/nodeStyle';
  import { viridisStops, FLOOR_PALETTE } from '../lib/colour';
  import { fmt } from '../lib/format';
  import { t } from '../lib/strings';
  const p = $derived(store.project);
  const s = $derived(colourScale(p, store.analysis));
</script>

{#if s.kind === 'floor'}
  <div class="legend">
    {#each [...p.floors].reverse() as f (f.id)}
      <span class="sw" style:background={FLOOR_PALETTE[p.floors.indexOf(f) % FLOOR_PALETTE.length]}></span>{f.name}
    {/each}
  </div>
{:else if s.kind === 'group'}
  {#if p.groups.length}
    <div class="legend">
      {#each p.groups as g (g.id)}
        <span class="sw" style:background={g.color}></span>{g.name}
      {/each}
    </div>
  {/if}
{:else if s.kind !== 'none'}
  <div class="legend">
    <span>{s.kind === 'depth' ? t.colourDepth : t.colourIntegration}</span>
    <span class="num">{fmt(s.min, 2)}</span>
    <span class="bar" style:background={`linear-gradient(90deg, ${viridisStops.join(',')})`}></span>
    <span class="num">{fmt(s.max, 2)}</span>
  </div>
{/if}

<style>
  .legend {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    font-family: var(--mono);
    flex-wrap: wrap;
  }
  .bar {
    width: 90px;
    height: 8px;
    border: 1px solid #111;
  }
  .sw {
    width: 10px;
    height: 10px;
    border: 1px solid #111;
    display: inline-block;
    margin-left: 6px;
  }
</style>
