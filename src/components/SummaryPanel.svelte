<script lang="ts">
  import { store } from '../lib/state.svelte';
  import { fmt } from '../lib/format';
  import { t } from '../lib/strings';
  import Help from './Help.svelte';
  const s = $derived(store.summaries);
  const hasExt = $derived(store.project.nodes.some((n) => n.exterior));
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
        <tr><td>{t.sumTypes}<Help topic="types" /></td>{#each s as x (x.key)}<td class="num">{x.types.A}/{x.types.B}/{x.types.C}/{x.types.D}</td>{/each}</tr>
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
  .num {
    text-align: right;
    font-family: var(--mono);
  }
</style>
