<script lang="ts">
  import { tick } from 'svelte';
  import { store } from '../lib/state.svelte';
  import { fmt } from '../lib/format';
  import { t } from '../lib/strings';
  import Help from './Help.svelte';
  import { floorOf } from '../lib/graph';

  type Col = 'label' | 'group' | 'floor' | 'depth' | 'td' | 'md' | 'ra' | 'rra' | 'integration' | 'type' | 'vis';
  let sortBy = $state<Col>('label');
  let asc = $state(true);

  const p = $derived(store.project);
  const groupName = (gid: string | null) => p.groups.find((g) => g.id === gid)?.name ?? '';

  const rows = $derived.by(() => {
    const out = p.nodes.map((n) => {
      const m = store.analysis.nodes.get(n.id)!;
      return { n, m, vis: store.visibility.count.get(n.id) ?? 0 };
    });
    const key = (r: (typeof out)[number]): number | string | null => {
      switch (sortBy) {
        case 'label':
          return r.n.label;
        case 'group':
          return groupName(r.n.group);
        case 'floor':
          return p.floors.findIndex((f) => f.id === floorOf(p, r.n));
        case 'type':
          return r.m.type;
        case 'vis':
          return r.vis;
        default:
          return r.m[sortBy];
      }
    };
    out.sort((x, y) => {
      // exterior always last
      if (!!x.n.exterior !== !!y.n.exterior) return x.n.exterior ? 1 : -1;
      const a = key(x);
      const b = key(y);
      if (a === b) return 0;
      if (a === null) return 1;
      if (b === null) return -1;
      const c = typeof a === 'string' ? a.localeCompare(String(b), undefined, { numeric: true }) : (a as number) - (b as number);
      return asc ? c : -c;
    });
    return out;
  });

  function sort(c: Col) {
    if (sortBy === c) asc = !asc;
    else {
      sortBy = c;
      asc = c === 'label' || c === 'group' || c === 'type';
    }
  }

  let tbody: HTMLTableSectionElement;
  $effect(() => {
    const id = store.selected[0];
    if (!id) return;
    tick().then(() => tbody?.querySelector(`[data-row="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' }));
  });

  const cols: { c: Col; label: string; help?: string; num?: boolean }[] = $derived([
    { c: 'label', label: t.colLabel },
    { c: 'group', label: t.colGroup },
    ...(p.floors.length > 1 ? [{ c: 'floor' as Col, label: t.floor }] : []),
    { c: 'depth', label: t.colDepth, help: 'depth', num: true },
    { c: 'td', label: t.colTD, num: true },
    { c: 'md', label: t.colMD, help: 'meandepth', num: true },
    { c: 'ra', label: t.colRA, num: true },
    { c: 'rra', label: t.colRRA, num: true },
    { c: 'integration', label: t.colInt, help: 'integration', num: true },
    { c: 'type', label: t.colType, help: 'types' },
    ...(p.settings.visualLayer ? [{ c: 'vis' as Col, label: t.colVis, num: true }] : []),
  ]);
</script>

<div class="wrap">
  <table>
    <thead>
      <tr>
        {#each cols as col (col.c)}
          <th class:num={col.num} aria-sort={sortBy === col.c ? (asc ? 'ascending' : 'descending') : 'none'}>
            <button class="sort" onclick={() => sort(col.c)}>
              {col.label}{sortBy === col.c ? (asc ? ' ↑' : ' ↓') : ''}
            </button>
            {#if col.help}<Help topic={col.help} />{/if}
          </th>
        {/each}
      </tr>
    </thead>
    <tbody bind:this={tbody}>
      {#each rows as r (r.n.id)}
        <tr
          data-row={r.n.id}
          class:sel={store.selected.includes(r.n.id)}
          class:hov={store.hovered === r.n.id}
          class:ext={r.n.exterior}
          onclick={(e) => store.select(r.n.id, e.shiftKey || e.metaKey || e.ctrlKey)}
          onpointerenter={() => (store.hovered = r.n.id)}
          onpointerleave={() => (store.hovered = null)}
        >
          <td class="mono">{r.n.label}{r.n.exterior ? ' ' + t.exteriorRow : ''}{#if r.n.name}<span class="nm">{r.n.name}</span>{/if}</td>
          <td>{groupName(r.n.group)}</td>
          {#if p.floors.length > 1}<td>{p.floors.find((f) => f.id === floorOf(p, r.n))?.name}</td>{/if}
          <td class="num">{fmt(r.m.depth)}</td>
          <td class="num">{r.m.td}</td>
          <td class="num">{fmt(r.m.md)}</td>
          <td class="num">{fmt(r.m.ra)}</td>
          <td class="num">{fmt(r.m.rra)}</td>
          <td class="num">{fmt(r.m.integration)}</td>
          <td class="mono">{r.m.type}</td>
          {#if p.settings.visualLayer}<td class="num">{r.vis}</td>{/if}
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .nm {
    font-family: var(--sans, inherit);
    color: #777;
    margin-left: 6px;
    font-size: 11px;
  }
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
    border-bottom: 1px solid #111;
    white-space: nowrap;
    font-weight: normal;
    padding: 4px 6px;
    z-index: 1;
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
  th.num {
    text-align: right;
  }
  .mono {
    font-family: var(--mono);
  }
  tr {
    cursor: pointer;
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
