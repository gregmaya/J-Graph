<script lang="ts">
  import { store } from '../lib/state.svelte';
  import { fmt } from '../lib/format';
  import { t } from '../lib/strings';
  import { floorOf } from '../lib/graph';

  /** Compact, read-only summary of the selected space (used in the embed). */
  const p = $derived(store.project);
  const n = $derived(p.nodes.find((x) => x.id === store.selected[0]));
  const m = $derived(n ? store.analysis.nodes.get(n.id) : undefined);
  const meta = $derived(
    n
      ? [
          p.groups.find((g) => g.id === n.group)?.name,
          p.floors.length > 1 ? p.floors.find((f) => f.id === floorOf(p, n))?.name : null,
          n.exterior ? t.isExterior : null,
        ].filter(Boolean)
      : [],
  );
</script>

{#if n && m}
  <div class="card" role="dialog" aria-label={`${t.space} ${n.label}`}>
    <div class="hd">
      <strong>{n.label}</strong>
      <span class="meta">{meta.join(' · ')}</span>
      <button class="x" onclick={() => (store.selected = [])} aria-label={t.close}>×</button>
    </div>
    <dl>
      <dt>{t.colDepth}</dt><dd>{fmt(m.depth)}</dd>
      <dt>{t.colMD}</dt><dd>{fmt(m.md)}</dd>
      <dt>{t.colInt}</dt><dd>{fmt(m.integration)}</dd>
      <dt>{t.colType}</dt><dd>{m.type}</dd>
    </dl>
    <label class="o"><input type="checkbox" checked={store.isOrigin(n.id)} onchange={() => store.toggleOrigin(n.id)} /> {t.isOrigin}</label>
  </div>
{/if}

<style>
  .card {
    position: absolute;
    right: 10px;
    bottom: 44px;
    width: 190px;
    background: #fff;
    border: 1px solid #111;
    box-shadow: 3px 3px 0 #0001;
    padding: 6px 10px 8px;
    z-index: 20;
    font-size: 12px;
  }
  .hd {
    display: flex;
    align-items: baseline;
    gap: 6px;
    margin-bottom: 4px;
  }
  strong {
    font: 15px var(--mono);
    color: var(--accent);
  }
  .meta {
    flex: 1;
    color: #666;
    font-size: 11px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .x {
    border: 0;
    background: none;
    padding: 0 2px;
    font-size: 15px;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 1px 10px;
    margin: 0 0 4px;
  }
  dt {
    color: #555;
  }
  dd {
    margin: 0;
    font-family: var(--mono);
    text-align: right;
  }
  .o {
    font-size: 12px;
  }
  @media (max-width: 760px) {
    .card {
      display: none;
    }
  }
</style>
