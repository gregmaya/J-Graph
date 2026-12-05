<script lang="ts">
  import { store } from '../lib/state.svelte';
  import { fmt } from '../lib/format';
  import { t } from '../lib/strings';
  import Help from './Help.svelte';
  import VisualMini from './VisualMini.svelte';

  const p = $derived(store.project);
  const s = $derived(store.summaries);
  const pct = (x: number | null) => (x === null ? t.na : `${Math.round(x * 100)}%`);

  function set(key: 'visualLayer' | 'countSelf', v: boolean) {
    store.edit((pp) => {
      pp.settings[key] = v;
    });
    if (key === 'visualLayer' && !v && store.mode === 'visual') store.mode = 'select';
  }
</script>

<section class="panel">
  <h2>{t.visualLayer} <span class="tag">{t.experimental}</span><Help topic="visual" /></h2>
  <label class="chk"><input type="checkbox" checked={p.settings.visualLayer} onchange={(e) => set('visualLayer', (e.target as HTMLInputElement).checked)} /> {t.visualOn}</label>
  {#if p.settings.visualLayer}
    <label class="chk"><input type="checkbox" checked={p.settings.countSelf} onchange={(e) => set('countSelf', (e.target as HTMLInputElement).checked)} /> {t.countSelf}</label><Help topic="countself" />
    <p class="muted small">{t.visualNote}</p>
    <div class="scroll">
      <table>
        <thead>
          <tr><th></th>{#each s as x (x.key)}<th class="num">{x.key === 'all' ? t.allSpaces : x.name}</th>{/each}</tr>
        </thead>
        <tbody>
          <tr><td>{t.sumSpaces}</td>{#each s as x (x.key)}<td class="num">{x.spaces}</td>{/each}</tr>
          <tr><td>{t.visRelations}</td>{#each s as x (x.key)}<td class="num">{x.visualRelations}</td>{/each}</tr>
          <tr><td>{t.visAverage}</td>{#each s as x (x.key)}<td class="num">{fmt(x.meanVisibility, 2)}</td>{/each}</tr>
          <tr><td>{t.visOutside}</td>{#each s as x (x.key)}<td class="num">{x.viewOutside}</td>{/each}</tr>
          <tr><td>{t.visOutsideShare}</td>{#each s as x (x.key)}<td class="num">{pct(x.viewOutsideShare)}</td>{/each}</tr>
        </tbody>
      </table>
    </div>
    <h3>{t.allVisual}</h3>
    <VisualMini />
    <p class="muted small">{t.allVisualHint}</p>
  {/if}
</section>

<style>
  .tag {
    font-size: 10px;
    border: 1px solid var(--accent);
    color: var(--accent);
    padding: 0 4px;
    margin-left: 4px;
    vertical-align: middle;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .chk {
    display: inline-block;
    margin: 2px 0;
    font-size: 13px;
  }
  .scroll {
    overflow-x: auto;
  }
  table {
    border-collapse: collapse;
    font-size: 12px;
    width: 100%;
    margin: 4px 0 8px;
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
  h3 {
    font-size: 12px;
    font-weight: normal;
    margin: 8px 0 4px;
  }
</style>
