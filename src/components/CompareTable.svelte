<script lang="ts">
  import { tick } from 'svelte';
  import { store } from '../lib/state.svelte';
  import { fmt } from '../lib/format';
  import { t } from '../lib/strings';
  import Help from './Help.svelte';
  import type { CompareRow } from '../lib/graph';

  let { rows }: { rows: CompareRow[] } = $props();

  type Col = 'label' | 'status' | 'type' | 'depth' | 'dDepth' | 'int' | 'dInt' | 'pct' | 'dPct';
  let sortBy = $state<Col>('dPct');
  let asc = $state(false);
  let byMagnitude = $state(true);

  const key = (r: CompareRow): number | string | null => {
    switch (sortBy) {
      case 'label':
        return r.label;
      case 'status':
        return r.status;
      case 'type':
        return `${r.a?.type ?? '-'}${r.b?.type ?? '-'}`;
      case 'depth':
        return r.b?.depth ?? r.a?.depth ?? null;
      case 'dDepth':
        return r.dDepth === null ? null : byMagnitude ? Math.abs(r.dDepth) : r.dDepth;
      case 'int':
        return r.b?.integration ?? null;
      case 'dInt':
        return r.dIntegration === null ? null : byMagnitude ? Math.abs(r.dIntegration) : r.dIntegration;
      case 'pct':
        return r.pctB;
      case 'dPct':
        return r.dPct === null ? null : byMagnitude ? Math.abs(r.dPct) : r.dPct;
    }
  };
  const sorted = $derived.by(() => {
    void sortBy;
    void asc;
    return [...rows].sort((x, y) => {
      if (x.exterior !== y.exterior) return x.exterior ? 1 : -1;
      const a = key(x);
      const b = key(y);
      if (a === b) return x.label.localeCompare(y.label, undefined, { numeric: true });
      if (a === null) return 1;
      if (b === null) return -1;
      const c = typeof a === 'string' ? a.localeCompare(String(b), undefined, { numeric: true }) : (a as number) - (b as number);
      return asc ? c : -c;
    });
  });
  function sort(c: Col) {
    if (sortBy === c) {
      if (c.startsWith('d') && !asc && byMagnitude) byMagnitude = false;
      else asc = !asc;
    } else {
      sortBy = c;
      asc = c === 'label' || c === 'status' || c === 'type';
      byMagnitude = true;
    }
  }
  const arrow = (c: Col) => (sortBy === c ? (asc ? ' ↑' : ' ↓') + (c.startsWith('d') && byMagnitude ? '|·|' : '') : '');
  const sgn = (v: number | null, d = 3) => (v === null ? '' : v > 0 ? '+' + fmt(v, d) : v < 0 ? '−' + fmt(-v, d) : '0');
  const pct = (v: number | null) => (v === null ? t.na : String(Math.round(v)));
  const statusText = (r: CompareRow) =>
    r.status === 'added' ? t.stAdded : r.status === 'removed' ? t.stRemoved : r.status === 'changed' ? t.stChanged : '';

  let tbody: HTMLTableSectionElement;
  $effect(() => {
    const id = store.selected[0];
    if (!id) return;
    tick().then(() => tbody?.querySelector(`[data-row="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' }));
  });
</script>

<div class="wrap">
  <table>
    <thead>
      <tr class="grp">
        <th colspan="3"></th>
        <th colspan="3">{t.colDepth}<Help topic="depth" /></th>
        <th colspan="3">{t.colInt}<Help topic="integration" /></th>
        <th colspan="3">{t.colIntRank}<Help topic="compare" /></th>
      </tr>
      <tr>
        <th><button class="sort" onclick={() => sort('label')}>{t.colLabel}{arrow('label')}</button></th>
        <th><button class="sort" onclick={() => sort('status')}>{t.status}{arrow('status')}</button></th>
        <th><button class="sort" onclick={() => sort('type')}>{t.colType} A→B{arrow('type')}</button></th>
        <th class="num">A</th>
        <th class="num"><button class="sort" onclick={() => sort('depth')}>B{arrow('depth')}</button></th>
        <th class="num"><button class="sort" onclick={() => sort('dDepth')}>{t.delta}{arrow('dDepth')}</button></th>
        <th class="num">A</th>
        <th class="num"><button class="sort" onclick={() => sort('int')}>B{arrow('int')}</button></th>
        <th class="num"><button class="sort" onclick={() => sort('dInt')}>{t.delta}{arrow('dInt')}</button></th>
        <th class="num">A</th>
        <th class="num"><button class="sort" onclick={() => sort('pct')}>B{arrow('pct')}</button></th>
        <th class="num"><button class="sort" onclick={() => sort('dPct')}>{t.delta}{arrow('dPct')}</button></th>
      </tr>
    </thead>
    <tbody bind:this={tbody}>
      {#each sorted as r (r.id)}
        <tr
          data-row={r.id}
          class:sel={store.selected.includes(r.id)}
          class:hov={store.hovered === r.id}
          class:ext={r.exterior}
          class:gone={r.status === 'removed'}
          onclick={(e) => store.select(r.id, e.shiftKey || e.metaKey || e.ctrlKey)}
          onpointerenter={() => (store.hovered = r.id)}
          onpointerleave={() => (store.hovered = null)}
        >
          <td class="mono">{r.label}{r.exterior ? ' ' + t.exteriorRow : ''}</td>
          <td class="st st-{r.status}">{statusText(r)}</td>
          <td class="mono" class:chg={r.typeChanged}>{r.a?.type ?? '–'}{r.typeChanged || !r.a || !r.b ? '→' + (r.b?.type ?? '–') : ''}</td>
          <td class="num">{r.a ? fmt(r.a.depth) : '–'}</td>
          <td class="num">{r.b ? fmt(r.b.depth) : '–'}</td>
          <td class="num d" class:up={(r.dDepth ?? 0) > 0} class:down={(r.dDepth ?? 0) < 0}>{sgn(r.dDepth, 0)}</td>
          <td class="num">{r.a ? fmt(r.a.integration) : '–'}</td>
          <td class="num">{r.b ? fmt(r.b.integration) : '–'}</td>
          <td class="num d" class:up={(r.dIntegration ?? 0) > 0} class:down={(r.dIntegration ?? 0) < 0}>{sgn(r.dIntegration)}</td>
          <td class="num">{r.a ? pct(r.pctA) : '–'}</td>
          <td class="num">{r.b ? pct(r.pctB) : '–'}</td>
          <td class="num d" class:up={(r.dPct ?? 0) > 0} class:down={(r.dPct ?? 0) < 0}>{r.dPct === null ? '' : sgn(Math.round(r.dPct), 0)}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .wrap {
    overflow: auto;
    height: 100%;
  }
  table {
    border-collapse: collapse;
    width: 100%;
    font-size: 12px;
  }
  th {
    position: sticky;
    top: 0;
    background: #fff;
    text-align: left;
    white-space: nowrap;
    font-weight: normal;
    padding: 2px 6px;
    z-index: 1;
    color: #555;
  }
  tr:not(.grp) th {
    top: 20px;
    border-bottom: 1px solid #111;
  }
  .grp th {
    text-align: center;
    color: var(--accent);
    font-family: var(--mono);
    border-bottom: 1px solid #ddd;
  }
  th.num {
    text-align: right;
  }
  .sort {
    border: 0;
    background: none;
    padding: 0;
    font: inherit;
    color: var(--accent);
    cursor: pointer;
  }
  td {
    padding: 2px 6px;
    border-bottom: 1px solid #eee;
    white-space: nowrap;
  }
  .num {
    text-align: right;
    font-family: var(--mono);
  }
  .mono {
    font-family: var(--mono);
  }
  .d.up {
    color: #b35a0e;
  }
  .d.down {
    color: #2c5a8c;
  }
  .chg {
    color: var(--accent);
  }
  .st {
    font-size: 11px;
    color: #777;
  }
  .st-added {
    color: #b35a0e;
  }
  .st-removed {
    color: #2c5a8c;
  }
  tr {
    cursor: pointer;
  }
  tr.gone td {
    color: #888;
  }
  tr.hov td {
    background: #fdf1e6;
  }
  tr.sel td {
    background: #f8d8bb;
  }
  tr.ext td {
    color: #555;
    border-top: 1px solid #ccc;
  }
</style>
