<script lang="ts">
  import { store } from '../lib/state.svelte';
  import { fmt } from '../lib/format';
  import { t } from '../lib/strings';
  import Help from './Help.svelte';
  const s = $derived(store.summaries);
  const hasExt = $derived(store.project.nodes.some((n) => n.exterior));
  const TYPES = ['A', 'B', 'C', 'D'] as const;
  const total = (x: (typeof s)[number]) => TYPES.reduce((a, k) => a + x.types[k], 0);
  const pct = (n: number, tot: number) => (tot ? (100 * n) / tot : 0);
</script>

<section class="panel">
  <h2>{t.summary}</h2>
  <div class="scroll">
    <table>
      <thead>
        <tr>
          <th></th>
          {#each s as x (x.key)}<th class="num">{x.key === 'all' ? t.allSpaces : x.name}</th>{/each}
        </tr>
      </thead>
      <tbody>
        <tr><td>{t.sumSpaces}</td>{#each s as x (x.key)}<td class="num">{x.spaces}</td>{/each}</tr>
        <tr><td>{t.sumLinks}</td>{#each s as x (x.key)}<td class="num">{x.accessLinks}</td>{/each}</tr>
        <tr><td>{t.sumMaxDepth}</td>{#each s as x (x.key)}<td class="num">{fmt(x.maxDepth)}</td>{/each}</tr>
        <tr><td>{t.sumMeanMd}<Help topic="meandepth" /></td>{#each s as x (x.key)}<td class="num">{fmt(x.meanMd)}</td>{/each}</tr>
        <tr><td>{t.sumMeanInt}<Help topic="integration" /></td>{#each s as x (x.key)}<td class="num">{fmt(x.meanIntegration)}</td>{/each}</tr>
        <tr class="sec"><td colspan={s.length + 1}>{t.sumTypes}<Help topic="types" /></td></tr>
        {#each TYPES as ty (ty)}
          <tr class="type-row" data-type={ty}>
            <td class="ty">{ty}</td>
            {#each s as x (x.key)}
              {@const tot = total(x)}
              {@const p = pct(x.types[ty], tot)}
              <td class="bar-cell" title={t.typeShare(ty, x.types[ty], tot)} aria-label={t.typeShare(ty, x.types[ty], tot)}>
                <span class="track"><span class="fill" style:width="{p}%"></span></span>
                <span class="pct">{Math.round(p)}%</span>
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if hasExt}<p class="muted small">{t.sumExteriorNote}</p>{/if}
</section>

<style>
  .scroll {
    overflow-x: auto;
  }
  table {
    border-collapse: collapse;
    font-size: 12px;
    width: 100%;
  }
  th {
    font-weight: normal;
    color: #555;
    text-align: right;
    border-bottom: 1px solid #111;
    padding: 2px 4px;
    white-space: nowrap;
  }
  td {
    padding: 2px 4px;
    border-bottom: 1px solid #eee;
    white-space: nowrap;
  }
  .sec td {
    padding-top: 8px;
    color: #111;
    border-bottom: 0;
  }
  .ty {
    font-family: var(--mono);
    padding-left: 10px;
  }
  .bar-cell {
    min-width: 92px;
    cursor: default;
  }
  .track {
    display: inline-block;
    vertical-align: middle;
    width: calc(100% - 34px);
    min-width: 50px;
    height: 9px;
    background: #eee;
  }
  .fill {
    display: block;
    height: 100%;
    background: #555;
  }
  .bar-cell:hover .fill {
    background: var(--accent);
  }
  .pct {
    display: inline-block;
    width: 30px;
    text-align: right;
    font: 11px var(--mono);
    color: #555;
    vertical-align: middle;
  }
  .num {
    text-align: right;
    font-family: var(--mono);
  }
</style>
