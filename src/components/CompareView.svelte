<script lang="ts">
  import { store } from '../lib/state.svelte';
  import { analyse, jLayout, toCsv, visibility, type Project } from '../lib/graph';
  import { jGeometry } from '../lib/jgraphGeometry';
  import { diverging, viridisStops } from '../lib/colour';
  import { nodeFill, sharedScale } from '../lib/nodeStyle';
  import { fmt } from '../lib/format';
  import { download, slug, svgString, svgToPng, composeSheet, type SheetPart, attributionLine, csvWithSource } from '../lib/exporting';
  import { colourLegend, linkLegend } from '../lib/legends';
  import { t } from '../lib/strings';
  import JGraphView from './JGraphView.svelte';
  import ComparePlan from './ComparePlan.svelte';
  import CompareTable from './CompareTable.svelte';
  import CompareSummary from './CompareSummary.svelte';
  import Help from './Help.svelte';
  import AttributionLine from './AttributionLine.svelte';

  let { tab = 'jgraph' }: { tab?: string } = $props();

  const pair = $derived(store.comparePair);
  const cmp = $derived(pair.comparison);
  const name = (id: string) => store.scenarios.find((s) => s.id === id)?.name ?? '';
  const nameA = $derived(name(store.compareA));
  const nameB = $derived(name(store.compareB));

  function source(p: Project) {
    const a = analyse(p);
    return {
      project: p,
      analysis: a,
      visibility: visibility(p),
      layout: jLayout(a.adj, new Map([...a.nodes].map(([id, m]) => [id, m.depth]))),
    };
  }
  const srcA = $derived(source(pair.a));
  const srcB = $derived(source(pair.b));
  const frame = $derived.by(() => {
    const ga = jGeometry(srcA.layout);
    const gb = jGeometry(srcB.layout);
    return { width: Math.max(ga.width, gb.width), height: Math.max(ga.height, gb.height) };
  });

  const maxD = $derived(Math.max(10, ...cmp.rows.map((r) => Math.abs(r.dPct ?? 0))));
  const byId = $derived(new Map(cmp.rows.map((r) => [r.id, r])));
  const mode = $derived(store.compareColour ?? store.project.settings.colourBy);
  const scale = $derived(
    sharedScale(mode === 'change' ? 'none' : mode, [
      { p: srcA.project, a: srcA.analysis },
      { p: srcB.project, a: srcB.analysis },
    ]),
  );
  const changeColour = (id: string) => {
    const r = byId.get(id);
    if (!r || r.dPct === null) return '#dddddd';
    return diverging(r.dPct / maxD);
  };
  // one function per scenario: integration and depth are that scenario's own values, on the shared scale
  const colourA = $derived((id: string) => (mode === 'change' ? changeColour(id) : nodeFill(srcA.project, srcA.analysis, scale, id)));
  const colourB = $derived((id: string) => (mode === 'change' ? changeColour(id) : nodeFill(srcB.project, srcB.analysis, scale, id)));
  const colourPlan = $derived((id: string) => (srcB.project.nodes.some((n) => n.id === id) ? colourB(id) : colourA(id)));

  const added = $derived(cmp.rows.filter((r) => r.status === 'added').length);
  const removed = $derived(cmp.rows.filter((r) => r.status === 'removed').length);

  function swap() {
    [store.compareA, store.compareB] = [store.compareB, store.compareA];
  }

  let jA = $state<JGraphView>();
  let jB = $state<JGraphView>();
  let planC = $state<ComparePlan>();
  let svgA = $state<SVGSVGElement>();
  let svgB = $state<SVGSVGElement>();
  let svgP = $state<SVGSVGElement>();
  let xmenu = $state<HTMLDetailsElement>();
  const frameTick = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
  const fileBase = () => `${slug(store.project.name)}-${slug(nameA)}-vs-${slug(nameB)}`;
  const legends = () => [
    colourLegend(mode, store.project, scale.min, scale.max),
    linkLegend({ floors: store.project.floors.length > 1, visual: store.project.settings.visualLayer, changes: true }),
  ];
  const changeLine = () => t.changesSummary(added, removed, cmp.linksAdded.length, cmp.linksRemoved.length);

  async function save(sheet: { text: string; width: number; height: number }, name: string, png: boolean) {
    if (png) download(`${name}.png`, await svgToPng(sheet.text, sheet.width, sheet.height));
    else download(`${name}.svg`, sheet.text, 'image/svg+xml');
  }

  /** Both J-graphs on one sheet, at the same scale. */
  async function exportJgraphs(png = false) {
    xmenu?.removeAttribute('open');
    if (!svgA || !svgB) return;
    jA?.fit();
    jB?.fit();
    await frameTick();
    const sheet = composeSheet(
      [
        { svg: svgString(svgA), title: `A · ${nameA}` },
        { svg: svgString(svgB), title: `B · ${nameB}` },
      ],
      { title: `${store.project.name}: ${nameA} vs ${nameB}`, subtitle: changeLine(), legends: [legends()[0]], footer: attributionLine(store.project.attribution) },
    );
    await save(sheet, `${fileBase()}-jgraphs`, png);
  }

  /** The plan with changes, every floor side by side (top floor first). */
  async function exportPlans(png = false) {
    xmenu?.removeAttribute('open');
    const wasOpen = store.compareBottomOpen;
    if (!wasOpen) store.compareBottomOpen = true; // the plan must be laid out to be drawn
    await frameTick();
    const keep = store.activeFloor;
    const parts: SheetPart[] = [];
    store.exportPx = 450;
    for (const f of [...store.project.floors].reverse()) {
      store.activeFloor = f.id;
      await frameTick();
      planC?.fit();
      await frameTick();
      if (svgP) parts.push({ svg: svgString(svgP), title: f.name });
    }
    store.activeFloor = keep;
    store.exportPx = null;
    if (!wasOpen) store.compareBottomOpen = false;
    const sheet = composeSheet(parts, {
      title: `${store.project.name}: ${nameA} vs ${nameB}`,
      subtitle: changeLine(),
      panelHeight: 520,
      legends: legends(),
      footer: attributionLine(store.project.attribution),
    });
    await save(sheet, `${fileBase()}-plans`, png);
  }

  function exportSummaryCsv() {
    xmenu?.removeAttribute('open');
    const rows = cmp.summary.map((r) => [
      r.key,
      r.a,
      r.b,
      r.a === null || r.b === null ? null : r.b - r.a,
      r.sizeNormalised ? 1 : 0,
    ]);
    download(`${fileBase()}-summary.csv`, csvWithSource(toCsv(['measure', `a: ${nameA}`, `b: ${nameB}`, 'b_minus_a', 'size_independent'], rows), store.project.attribution), 'text/csv');
  }

  function exportCsv() {
    xmenu?.removeAttribute('open');
    const rows = cmp.rows.map((r) => [
      r.label, r.status, r.exterior ? 1 : 0, r.a?.type ?? '', r.b?.type ?? '',
      r.a?.depth ?? null, r.b?.depth ?? null, r.dDepth,
      r.a?.integration ?? null, r.b?.integration ?? null, r.dIntegration,
      r.pctA, r.pctB, r.dPct,
    ]);
    download(
      `${slug(store.project.name)}-${slug(nameA)}-vs-${slug(nameB)}.csv`,
      csvWithSource(toCsv(['space', 'change', 'exterior', 'type_a', 'type_b', 'depth_a', 'depth_b', 'depth_delta', 'integration_a', 'integration_b', 'integration_delta', 'int_rank_a', 'int_rank_b', 'int_rank_delta'], rows), store.project.attribution),
      'text/csv',
    );
  }
</script>

<div class="cmp" data-tab={tab} class:bottom-closed={!store.compareBottomOpen}>
  <div class="hd">
    <h2>{t.compareTitle}<Help topic="compare" /></h2>
    <label>A <select bind:value={store.compareA}>{#each store.scenarios as s (s.id)}<option value={s.id}>{s.name}</option>{/each}</select></label>
    <button onclick={swap} aria-label={t.swap} title={t.swap}>⇄</button>
    <label>B <select bind:value={store.compareB}>{#each store.scenarios as s (s.id)}<option value={s.id}>{s.name}</option>{/each}</select></label>
    {#if store.compareA === store.compareB}
      <span class="warn">{t.sameScenario}</span>
    {:else}
      <span class="muted">{t.changesSummary(added, removed, cmp.linksAdded.length, cmp.linksRemoved.length)}</span>
    {/if}
    <details class="xmenu" bind:this={xmenu}>
      <summary>{t.exports} ▾</summary>
      <div class="pop">
        <span class="sec">{t.exportFigures}</span>
        <button onclick={() => exportJgraphs()}>{t.exportCompareJgraphsSvg}</button>
        <button onclick={() => exportJgraphs(true)}>{t.exportCompareJgraphsPng}</button>
        <button onclick={() => exportPlans()}>{t.exportComparePlanSvg}</button>
        <button onclick={() => exportPlans(true)}>{t.exportComparePlanPng}</button>
        <span class="sec">{t.exportData}</span>
        <button onclick={exportCsv}>{t.exportCompareTableCsv}</button>
        <button onclick={exportSummaryCsv}>{t.exportCompareSummaryCsv}</button>
      </div>
    </details>
    <span class="legend">
      <label>{t.colourBy}
        <select value={mode} onchange={(e) => (store.compareColour = (e.target as HTMLSelectElement).value as typeof store.compareColour)}>
          <option value="group">{t.colourGroup}</option>
          <option value="integration">{t.colourIntegration}</option>
          <option value="depth">{t.colourDepth}</option>
          <option value="change">{t.colourChange}</option>
          <option value="none">{t.colourNone}</option>
        </select>
      </label>
      {#if mode === 'change'}
        <span>{t.lessCentral}</span>
        <span class="bar" style:background={`linear-gradient(90deg, ${diverging(-1)}, #fff, ${diverging(1)})`}></span>
        <span>{t.moreCentral}</span>
      {:else if mode === 'integration' || mode === 'depth'}
        <span class="num">{fmt(scale.min, 2)}</span>
        <span class="bar" style:background={`linear-gradient(90deg, ${viridisStops.join(',')})`}></span>
        <span class="num">{fmt(scale.max, 2)}</span>
      {:else if mode === 'group'}
        {#each store.project.groups as g (g.id)}<span class="sw" style:background={g.color}></span>{g.name}{/each}
      {/if}
    </span>
  </div>

  <div class="grid">
    <section class="pane ja">
      <div class="phd"><h3>A · {nameA}</h3></div>
      <div class="canvas"><JGraphView bind:this={jA} bind:svgEl={svgA} source={srcA} {frame} nodeColour={colourA} label={`J-graph A: ${nameA}`} /></div>
    </section>
    <section class="pane jb">
      <div class="phd"><h3>B · {nameB}</h3></div>
      <div class="canvas"><JGraphView bind:this={jB} bind:svgEl={svgB} source={srcB} {frame} nodeColour={colourB} label={`J-graph B: ${nameB}`} /></div>
    </section>
    <div class="bar-row">
      <button class="drawer" aria-expanded={store.compareBottomOpen} onclick={() => store.toggleBottom('compare')}>
        <span class="chev" aria-hidden="true">{store.compareBottomOpen ? '▾' : '▸'}</span>
        <h3>{t.changesPanel}</h3>
        <span class="muted small">{store.compareBottomOpen ? t.hidePanel : t.showPanel}</span>
      </button>
    </div>
    <section class="pane plan">
      <div class="phd">
        <h3>{t.planView}</h3>
        {#if store.project.floors.length > 1}
          <span class="ftabs">
            {#each [...store.project.floors].reverse() as fl (fl.id)}
              <button class:on={fl.id === store.currentFloor()} onclick={() => (store.activeFloor = fl.id)}>{fl.name}</button>
            {/each}
          </span>
        {/if}
        <span class="small muted"><span class="ln add"></span>{t.linkAdded} <span class="ln rem"></span>{t.linkRemoved}</span>
      </div>
      <div class="canvas"><ComparePlan bind:this={planC} bind:svgEl={svgP} a={pair.a} b={pair.b} comparison={cmp} nodeColour={colourPlan} /></div>
      <AttributionLine />
    </section>
    <section class="pane table"><CompareTable rows={cmp.rows} /></section>
    <aside class="side"><CompareSummary rows={cmp.summary} {nameA} {nameB} /></aside>
  </div>
</div>

<style>
  .cmp {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .hd {
    display: flex;
    align-items: center;
    gap: 8px 12px;
    padding: 4px 14px;
    flex-wrap: wrap;
    font-size: 12.5px;
    border-bottom: 1px solid #ddd;
  }
  .hd h2 {
    margin: 0;
  }
  .hd label {
    display: flex;
    gap: 4px;
    align-items: center;
    font-family: var(--mono);
  }
  .warn {
    color: #a23b00;
  }
  .legend {
    display: flex;
    gap: 6px;
    align-items: center;
    font-size: 11px;
    margin-left: auto;
    flex-wrap: wrap;
    min-width: 0;
    max-width: 100%;
  }
  .hd select {
    max-width: 100%;
  }
  .legend label {
    display: flex;
    gap: 4px;
    align-items: center;
    font-size: 12px;
  }
  .sw {
    width: 10px;
    height: 10px;
    border: 1px solid #111;
    display: inline-block;
    margin-left: 6px;
  }
  .bar {
    width: 90px;
    height: 8px;
    border: 1px solid #111;
  }
  .grid {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 1fr 1fr 310px;
    grid-template-rows: 1fr auto minmax(200px, 40%);
    grid-template-areas: 'ja jb side' 'bar bar side' 'plan table side';
  }
  .bottom-closed .grid {
    grid-template-rows: 1fr auto 0;
  }
  .bottom-closed .plan,
  .bottom-closed .table {
    display: none;
  }
  .bar-row {
    grid-area: bar;
    border-top: 1px solid #ddd;
    border-right: 1px solid #ddd;
    padding: 2px 10px;
  }
  .drawer {
    display: flex;
    align-items: baseline;
    gap: 8px;
    border: 0;
    background: none;
    padding: 2px 0;
    cursor: pointer;
    color: #111;
  }
  .drawer:hover:not(:disabled) {
    color: var(--accent);
  }
  .chev {
    color: var(--accent);
    width: 10px;
    font-size: 11px;
  }
  .pane {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    border-right: 1px solid #ddd;
  }
  .ja {
    grid-area: ja;
  }
  .jb {
    grid-area: jb;
  }
  .plan {
    grid-area: plan;
    border-top: 1px solid #ddd;
  }
  .table {
    grid-area: table;
    border-top: 1px solid #ddd;
  }
  .side {
    grid-area: side;
    overflow: auto;
    border-left: 1px solid #111;
    padding: 0 12px 20px;
  }
  .phd {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 10px;
    gap: 8px;
  }
  h3 {
    margin: 0;
    font: 12px var(--mono);
    color: #111;
  }
  .canvas {
    position: relative;
    flex: 1;
    min-height: 0;
  }
  .xmenu {
    position: relative;
  }
  .xmenu summary {
    cursor: pointer;
    list-style: none;
    border: 1px solid #111;
    padding: 2px 9px;
  }
  .xmenu summary::-webkit-details-marker {
    display: none;
  }
  .xmenu .pop {
    position: absolute;
    left: 0;
    top: 26px;
    z-index: 30;
    background: #fff;
    border: 1px solid #111;
    min-width: 280px;
    padding: 4px 0;
    display: flex;
    flex-direction: column;
    box-shadow: 3px 3px 0 #0001;
  }
  .xmenu .pop button {
    border: 0;
    text-align: left;
    padding: 4px 12px;
    font-size: 12.5px;
  }
  .xmenu .pop button:hover {
    background: #fdf1e6;
  }
  .sec {
    font: 11px var(--mono);
    color: var(--accent);
    padding: 6px 12px 2px;
  }
  .ftabs {
    display: flex;
    gap: 3px;
    margin-right: auto;
  }
  .ftabs button {
    font: 11px var(--mono);
    padding: 1px 6px;
    border-color: #bbb;
  }
  .ln {
    display: inline-block;
    width: 18px;
    height: 0;
    vertical-align: middle;
    margin: 0 4px 0 10px;
  }
  .ln.add {
    border-top: 3px solid #e07a1f;
  }
  .ln.rem {
    border-top: 2px dashed #3b6ea5;
  }

  @media (max-width: 760px) {
    .grid {
      display: block;
      position: relative;
    }
    .bar-row {
      display: none;
    }
    .cmp.bottom-closed[data-tab='plan'] .plan,
    .cmp.bottom-closed[data-tab='table'] .table {
      display: flex;
    }
    .pane,
    .side {
      display: none;
      position: absolute;
      inset: 0;
      border: 0;
    }
    .cmp[data-tab='jgraph'] .ja,
    .cmp[data-tab='plan'] .plan,
    .cmp[data-tab='table'] .table {
      display: flex;
    }
    .cmp[data-tab='jgraph'] .ja {
      bottom: 50%;
    }
    .cmp[data-tab='jgraph'] .jb {
      display: flex;
      top: 50%;
    }
    .cmp[data-tab='info'] .side {
      display: block;
    }
    .legend {
      margin-left: 0;
    }
  }
</style>
