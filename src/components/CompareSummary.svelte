<script lang="ts">
  import { fmt } from '../lib/format';
  import { t } from '../lib/strings';
  import Help from './Help.svelte';
  import type { CompareSummaryRow } from '../lib/graph';

  let { rows, nameA, nameB }: { rows: CompareSummaryRow[]; nameA: string; nameB: string } = $props();
  const show = (r: CompareSummaryRow, v: number | null) => (v === null ? t.na : r.pct ? `${Math.round(v * 100)}%` : fmt(v));
  const delta = (r: CompareSummaryRow) => {
    if (r.a === null || r.b === null) return '';
    const d = r.b - r.a;
    const s = r.pct ? `${Math.round(Math.abs(d) * 100)} pts` : fmt(Math.abs(d));
    return d > 0 ? '+' + s : d < 0 ? '−' + s : '0';
  };
</script>

<section class="panel">
  <h2>{t.summary}<Help topic="compare" /></h2>
  <table>
    <thead>
      <tr><th>{t.cmpMeasure}</th><th class="num" title={nameA}>A</th><th class="num" title={nameB}>B</th><th class="num">{t.cmpDelta}</th></tr>
    </thead>
    <tbody>
      {#each rows as r (r.key)}
        <tr>
          <td>{t.cmpRows[r.key]}{r.sizeNormalised ? '' : ' †'}</td>
          <td class="num">{show(r, r.a)}</td>
          <td class="num">{show(r, r.b)}</td>
          <td class="num">{delta(r)}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="muted small">{t.cmpSizeNote}</p>
  <p class="muted small">{t.sumExteriorNote}</p>
</section>

<style>
  table {
    border-collapse: collapse;
    font-size: 12px;
    width: 100%;
  }
  th {
    font-weight: normal;
    color: #555;
    text-align: left;
    border-bottom: 1px solid #111;
    padding: 2px 4px;
  }
  td {
    padding: 2px 4px;
    border-bottom: 1px solid #eee;
  }
  .num {
    text-align: right;
    font-family: var(--mono);
    white-space: nowrap;
  }
</style>
