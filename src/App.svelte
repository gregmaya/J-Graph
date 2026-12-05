<script lang="ts">
  import { onMount } from 'svelte';
  import { store, type Mode } from './lib/state.svelte';
  import { emptyProject, floorOf, imageOf, parseProject, serialiseProject, toCsv, ProjectError } from './lib/graph';
  import { download, svgString, svgToPng, slug, readFile, imageSize, composeSheet, type SheetPart, attributionLine, csvWithSource, withFooter } from './lib/exporting';
  import { colourLegend, linkLegend } from './lib/legends';
  import { colourScale } from './lib/nodeStyle';
  import { t } from './lib/strings';
  import example from '../examples/casa-rio-frio.jgraph.json';
  import PlanView from './components/PlanView.svelte';
  import JGraphView from './components/JGraphView.svelte';
  import Inspector from './components/Inspector.svelte';
  import GroupsPanel from './components/GroupsPanel.svelte';
  import MeasuresTable from './components/MeasuresTable.svelte';
  import SummaryPanel from './components/SummaryPanel.svelte';
  import VisualPanel from './components/VisualPanel.svelte';
  import Legend from './components/Legend.svelte';
  import Help from './components/Help.svelte';
  import MethodsPage from './components/MethodsPage.svelte';
  import ReferencesPanel from './components/ReferencesPanel.svelte';
  import ScenarioBar from './components/ScenarioBar.svelte';
  import CompareView from './components/CompareView.svelte';
  import HomePage from './components/HomePage.svelte';
  import SamplePanel from './components/SamplePanel.svelte';
  import { fetchManifest, loadSample } from './lib/samples';
  import AttributionLine from './components/AttributionLine.svelte';
  import SpaceCard from './components/SpaceCard.svelte';
  import FloorBar from './components/FloorBar.svelte';

  type Route = 'home' | 'app' | 'methods' | 'embed';
  const routeOf = (h: string): Route =>
    h.startsWith('#/methods') ? 'methods' : h.startsWith('#/app') ? 'app' : h.startsWith('#/embed') ? 'embed' : 'home';
  /** Embed mode (#/embed): a compact, view-only J-Graph on the example. It never reads or writes the saved project. */
  const embedAtStart = location.hash.startsWith('#/embed');
  let route = $state<Route>(routeOf(location.hash));
  let tab = $state<'plan' | 'jgraph' | 'table' | 'info'>('plan');
  let showRefs = $state(false);
  let showSamples = $state(false);
  /** Above this many spaces the J-graph drawing gets crowded (the measures don't change). */
  const LARGE = 50;
  let topH = $state(0);
  let ready = $state(false);
  let planSvg = $state<SVGSVGElement>();
  let jSvg = $state<SVGSVGElement>();
  let planView = $state<PlanView>()!;
  let jView = $state<JGraphView>()!;
  let fileMenu = $state<HTMLDetailsElement>();
  let exportMenu = $state<HTMLDetailsElement>();
  let projectInput = $state<HTMLInputElement>()!;
  let imageInput = $state<HTMLInputElement>()!;

  const p = $derived(store.project);
  const a = $derived(store.analysis);
  const comps = $derived(a.components.length);
  const pendingText = $derived.by(() => {
    const ls = store.linkStart;
    if (!ls || !((store.mode === 'link' && ls.kind === 'access') || (store.mode === 'visual' && ls.kind === 'visual'))) return '';
    const n = p.nodes.find((x) => x.id === ls.id);
    if (!n) return '';
    const fname = p.floors.length > 1 ? (p.floors.find((f) => f.id === floorOf(p, n))?.name ?? '') : '';
    return t.pendingLink(ls.kind, n.label, fname);
  });
  const curImg = $derived(imageOf(p, p.floors.find((f) => f.id === store.currentFloor())));

  function loadExample() {
    store.load(parseProject(JSON.stringify(example)));
    closeMenus();
  }

  function onHash() {
    const h = location.hash;
    if (h.startsWith('#/embed')) {
      if (route !== 'embed' || !store.embed) {
        store.embed = true;
        store.readonly = true;
        store.load(parseProject(JSON.stringify(example)));
      }
      route = 'embed';
      return;
    }
    if (h.startsWith('#/example/') || h.startsWith('#example=')) {
      loadExample();
      history.replaceState(null, '', '#/app');
      route = 'app';
      return;
    }
    // #/samples (old gallery links) opens the tool with the sample panel
    if (h.startsWith('#/samples')) {
      history.replaceState(null, '', '#/app');
      route = 'app';
      showSamples = true;
      return;
    }
    // #/app/sample/<id>: load that sample with its graph
    const m = h.match(/^#\/app\/sample\/([\w-]+)/);
    if (m) {
      history.replaceState(null, '', '#/app');
      route = 'app';
      openSampleById(m[1]);
      return;
    }
    route = routeOf(h);
    if (route !== 'app') window.scrollTo(0, 0);
  }

  async function openSampleById(id: string) {
    try {
      const rec = (await fetchManifest()).samples.find((s) => s.id === id);
      if (!rec) throw new Error(id);
      useSample(await loadSample(rec, rec.stats.spaces ? 'graph' : 'blank'));
    } catch {
      alert(t.sampleLoadError);
      showSamples = true;
    }
  }

  function useSample(proj: Parameters<typeof store.load>[0]) {
    if (p.nodes.length && !confirm(t.confirmReplace)) return;
    store.load(proj);
    showSamples = false;
    if (route !== 'app') go('#/app');
  }

  const go = (r: '#/app' | '#/') => {
    location.hash = r;
  };
  const saved = $derived(p.nodes.length ? { name: p.name, spaces: p.nodes.length } : null);
  let openFromHome = false;

  onMount(() => {
    const mq = window.matchMedia('(max-width: 760px)');
    const setRO = () => {
      store.readonly = mq.matches || store.embed;
      if (mq.matches) {
        store.mode = 'select';
      }
    };
    setRO();
    mq.addEventListener('change', setRO);
    if (embedAtStart) {
      // never touch the browser's saved project from an embed (it shares the site with the full tool)
      onHash();
      ready = true;
    } else
      store.restore().then(() => {
        ready = true;
        onHash();
      });
    window.addEventListener('hashchange', onHash);
    return () => {
      mq.removeEventListener('change', setRO);
      window.removeEventListener('hashchange', onHash);
    };
  });

  // autosave, debounced
  let timer: ReturnType<typeof setTimeout>;
  $effect(() => {
    if (!ready || store.embed) return;
    $state.snapshot(store.project);
    clearTimeout(timer);
    timer = setTimeout(() => store.save(), 400);
  });

  function closeMenus() {
    fileMenu?.removeAttribute('open');
    exportMenu?.removeAttribute('open');
  }

  function newProject() {
    closeMenus();
    if (p.nodes.length && !confirm(t.confirmNew)) return;
    store.load(emptyProject());
  }

  async function openProject(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = '';
    if (!f) return;
    try {
      store.load(parseProject(await readFile(f, 'text')));
      if (openFromHome) go('#/app');
      openFromHome = false;
    } catch (err) {
      alert(t.openError + (err instanceof ProjectError ? ` (${err.message})` : ''));
    }
  }

  async function loadPlan(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = '';
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) {
      alert(t.imageError);
      return;
    }
    try {
      const image = await readFile(f, 'dataURL');
      const size = await imageSize(image);
      store.setFloorImage(store.currentFloor(), image, size.width, size.height);
      if (p.name === 'Untitled') store.project.name = f.name.replace(/\.[^.]+$/, '');
    } catch {
      alert(t.imageError);
    }
  }

  const base = () => slug(p.name);
  const fl = (n: (typeof p.nodes)[number]) => p.floors.find((f) => f.id === floorOf(p, n))?.name ?? '';
  const vert = (l: (typeof p.links)[number]) => {
    const a = p.nodes.find((n) => n.id === l.a);
    const b = p.nodes.find((n) => n.id === l.b);
    return !!a && !!b && floorOf(p, a) !== floorOf(p, b);
  };
  function save() {
    download(`${base()}.jgraph.json`, serialiseProject($state.snapshot(p) as typeof p), 'application/json');
    closeMenus();
  }

  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
  const originText = () => t.sheetOrigin(a.origins.map((o) => store.label(o)).join(', ') || '–');
  const scenarioName = () => (store.scenarios.length > 1 ? ` · ${store.scenarios.find((s) => s.id === store.activeScenarioId)?.name}` : '');

  /** Every floor's plan side by side on one sheet, top floor first, with legends. */
  async function exportAllFloors(png = false) {
    closeMenus();
    if (!planSvg) return;
    const keep = store.activeFloor;
    const parts: SheetPart[] = [];
    store.exportPx = 450;
    for (const f of [...p.floors].reverse()) {
      store.activeFloor = f.id;
      await frame();
      planView.fit();
      await frame();
      parts.push({ svg: svgString(planSvg), title: f.name });
    }
    store.activeFloor = keep;
    store.exportPx = null;
    const sc = colourScale(p, a);
    const sheet = composeSheet(parts, {
      title: p.name + scenarioName(),
      subtitle: originText(),
      panelHeight: 520,
      footer: attributionLine(p.attribution),
      legends: [
        colourLegend(p.settings.colourBy, p, sc.min, sc.max),
        linkLegend({ floors: p.floors.length > 1, visual: p.settings.visualLayer }),
      ],
    });
    const name = `${base()}-plans`;
    if (png) download(`${name}.png`, await svgToPng(sheet.text, sheet.width, sheet.height));
    else download(`${name}.svg`, sheet.text, 'image/svg+xml');
  }

  /** Summary measures for all spaces, each group and each floor (one column each). */
  function exportSummary() {
    closeMenus();
    const s = store.summaries;
    const pct = (x: number | null) => (x === null ? null : Math.round(x * 1000) / 10);
    const rows: [string, (x: (typeof s)[number]) => unknown][] = [
      ['spaces', (x) => x.spaces],
      ['access_links', (x) => x.accessLinks],
      ['max_depth_from_origins', (x) => x.maxDepth],
      ['mean_md', (x) => x.meanMd],
      ['mean_integration', (x) => x.meanIntegration],
      ['type_a', (x) => x.types.A],
      ['type_b', (x) => x.types.B],
      ['type_c', (x) => x.types.C],
      ['type_d', (x) => x.types.D],
      ['visual_relations', (x) => x.visualRelations],
      ['mean_visibility', (x) => x.meanVisibility],
      ['spaces_with_view_outside', (x) => x.viewOutside],
      ['view_outside_percent', (x) => pct(x.viewOutsideShare)],
    ];
    const header = ['measure', ...s.map((x) => (x.key === 'all' ? 'all spaces' : x.key.startsWith('floor:') ? `floor: ${x.name}` : `group: ${x.name}`))];
    download(`${base()}-summary.csv`, csvWithSource(toCsv(header, rows.map(([k, f]) => [k, ...s.map(f)])), p.attribution), 'text/csv');
  }

  async function exportSvg(which: 'plan' | 'jgraph', png = false) {
    closeMenus();
    const el = which === 'plan' ? planSvg : jSvg;
    if (!el) return;
    if (which === 'plan') {
      store.exportPx = 450;
      planView.fit();
    } else jView.fit();
    await frame();
    const s = withFooter(svgString(el), attributionLine(p.attribution));
    store.exportPx = null;
    const name = `${base()}-${which}`;
    if (png) download(`${name}.png`, await svgToPng(s.text, s.width, s.height));
    else download(`${name}.svg`, s.text, 'image/svg+xml');
  }

  function exportTable() {
    closeMenus();
    const g = (id: string | null) => p.groups.find((x) => x.id === id)?.name ?? '';
    const rows = p.nodes.map((n) => {
      const m = a.nodes.get(n.id)!;
      return [n.label, n.name ?? '', g(n.group), fl(n), n.exterior ? 1 : 0, store.isOrigin(n.id) ? 1 : 0, m.depth, m.td, m.md, m.ra, m.rra, m.integration, m.type, store.visibility.count.get(n.id), store.visibility.viewOutside.get(n.id) ? 1 : 0];
    });
    download(`${base()}-measures.csv`, csvWithSource(toCsv(['space', 'name', 'group', 'floor', 'exterior', 'origin', 'depth', 'td', 'md', 'ra', 'rra', 'integration', 'type', 'visibility', 'view_outside'], rows), p.attribution), 'text/csv');
  }
  function exportNodes() {
    closeMenus();
    const g = (id: string | null) => p.groups.find((x) => x.id === id)?.name ?? '';
    download(`${base()}-nodes.csv`, csvWithSource(toCsv(['id', 'label', 'name', 'x', 'y', 'floor', 'group', 'exterior', 'origin'], p.nodes.map((n) => [n.id, n.label, n.name ?? '', n.x, n.y, fl(n), g(n.group), n.exterior ? 1 : 0, store.isOrigin(n.id) ? 1 : 0])), p.attribution), 'text/csv');
  }
  function exportEdges() {
    closeMenus();
    download(`${base()}-links.csv`, csvWithSource(toCsv(['source', 'target', 'source_label', 'target_label', 'kind', 'vertical'], p.links.map((l) => [l.a, l.b, store.label(l.a), store.label(l.b), l.kind, vert(l) ? 1 : 0])), p.attribution), 'text/csv');
  }
  function exportJsonNoPlan() {
    closeMenus();
    const snap = $state.snapshot(p) as typeof p;
    download(`${base()}.graph.jgraph.json`, serialiseProject({ ...snap, plan: null }), 'application/json');
  }

  function setMode(m: Mode) {
    if (m !== store.mode) store.linkStart = null;
    store.mode = m;
    store.pickOrigins = false;
  }

  function onKey(e: KeyboardEvent) {
    const el = e.target as HTMLElement;
    const typing =
      el.closest('textarea, select, [contenteditable]') ||
      (el instanceof HTMLInputElement && !['checkbox', 'radio', 'range', 'color', 'button'].includes(el.type));
    if (typing) return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) store.redo();
      else store.undo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      store.selectAll();
      return;
    }
    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      store.redo();
      return;
    }
    if (mod) return;
    if (e.key === 'Escape') {
      if (store.linkStart) {
        store.linkStart = null;
        return;
      }
      if (store.cropping) {
        store.finishCrop(false);
        return;
      }
      store.selected = [];
      store.selectedLink = null;
      store.pickOrigins = false;
      return;
    }
    if (store.readonly) return;
    switch (e.key.toLowerCase()) {
      case 'delete':
      case 'backspace':
        e.preventDefault();
        store.deleteSelection();
        break;
      case 's':
        setMode('select');
        break;
      case 'a':
        setMode('add');
        break;
      case 'l':
        if (store.selected.length === 2) store.toggleLinkSelected('access');
        else setMode('link');
        break;
      case 'v':
        if (!p.settings.visualLayer) break;
        if (store.selected.length === 2) store.toggleLinkSelected('visual');
        else setMode('visual');
        break;
      case 'o':
        if (store.selected.length === 1) store.toggleOrigin(store.selected[0]);
        break;
    }
  }

  const modeHint = $derived(
    store.mode === 'add' ? t.modeAddHint : store.mode === 'link' ? t.modeLinkHint : store.mode === 'visual' ? t.modeVisualHint : t.modeSelectHint,
  );
  const originNote = $derived.by(() => {
    if (!a.origins.length) return t.noOrigin;
    if (a.usedDefaultOrigin) return t.defaultOrigin;
    if (a.origins.length === 1) return t.oneOrigin(store.label(a.origins[0]));
    return t.multiOrigin(a.origins.length);
  });
</script>

<svelte:window onkeydown={onKey} />

<input bind:this={projectInput} type="file" accept=".json,application/json" hidden onchange={openProject} />
<input bind:this={imageInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onchange={loadPlan} />

{#if route === 'methods'}
  <MethodsPage />
{:else if route === 'home'}
  {#if ready}
    <HomePage
      {saved}
      onexample={() => {
        loadExample();
        go('#/app');
      }}
      onnew={() => {
        if (p.nodes.length && !confirm(t.confirmNew)) return;
        store.load(emptyProject());
        go('#/app');
      }}
      onopen={() => {
        openFromHome = true;
        projectInput.click();
      }}
      oncontinue={() => go('#/app')}
      onsamples={() => {
        showSamples = true;
        go('#/app');
      }}
      onsample={(id) => (location.hash = `#/app/sample/${id}`)}
    />
  {/if}
{:else}
  <div class="app" data-tab={tab} class:bottom-closed={!store.bottomOpen} class:embed={route === 'embed'}>
    {#if route === 'embed'}
      <header class="top etop">
        <h1>{t.appTitle}</h1>
        <span class="ename">{p.name}</span>
        <nav><a href="https://gregmaya.github.io/J-Graph/#/example/casa-rio-frio" target="_blank" rel="noopener">{t.openFull} ↗</a></nav>
      </header>
    {:else}
    <header class="top" bind:clientHeight={topH}>
      <h1><a href="#/" title={t.home}>{t.appTitle}</a></h1>
      <input class="pname" value={p.name} aria-label={t.projectName} disabled={store.readonly} onchange={(e) => { const v = (e.target as HTMLInputElement).value.trim() || 'Untitled'; store.edit((pp) => { pp.name = v; }); }} />
      <nav>
        <details bind:this={fileMenu} class="menu">
          <summary>{t.file}</summary>
          <div class="pop">
            <button onclick={newProject}>{t.newProject}</button>
            <button onclick={() => { closeMenus(); projectInput.click(); }}>{t.openProject}</button>
            <button onclick={save}>{t.saveProject}</button>
            <hr />
            <button onclick={loadExample}>{t.loadExample}</button>
            <button onclick={() => { closeMenus(); showSamples = true; }}>{t.loadSampleMenu}</button>
          </div>
        </details>
        <details bind:this={exportMenu} class="menu">
          <summary>{t.exports}</summary>
          <div class="pop">
            <span class="sec">{t.exportFigures}</span>
            <button onclick={() => exportSvg('jgraph')}>{t.exportJgraphSvg}</button>
            <button onclick={() => exportSvg('jgraph', true)}>{t.exportJgraphPng}</button>
            <button onclick={() => exportSvg('plan')}>{t.exportPlanSvg}</button>
            <button onclick={() => exportSvg('plan', true)}>{t.exportPlanPng}</button>
            {#if p.floors.length > 1}
              <button onclick={() => exportAllFloors()}>{t.exportAllFloorsSvg}</button>
              <button onclick={() => exportAllFloors(true)}>{t.exportAllFloorsPng}</button>
            {/if}
            <span class="sec">{t.exportData}</span>
            <button onclick={exportTable}>{t.exportTableCsv}</button>
            <button onclick={exportSummary}>{t.exportSummaryCsv}</button>
            <button onclick={exportNodes}>{t.exportNodesCsv}</button>
            <button onclick={exportEdges}>{t.exportEdgesCsv}</button>
            <button onclick={exportJsonNoPlan}>{t.exportJson}</button>
          </div>
        </details>
        <a href="#/">{t.home}</a>
        <a href="#/methods">{t.methods}</a>
        <button class="link" onclick={() => (showRefs = !showRefs)}>{t.references}</button>
      </nav>
    </header>
    {/if}

    {#if !store.readonly && store.view === 'edit'}
      <div class="toolbar" role="toolbar">
        <div class="seg">
          <button class:on={store.mode === 'select' && !store.pickOrigins} onclick={() => setMode('select')} title="S">{t.modeSelect}</button>
          <button class:on={store.mode === 'add' && !store.pickOrigins} onclick={() => setMode('add')} title="A">{t.modeAdd}</button>
          <button class:on={store.mode === 'link' && !store.pickOrigins} onclick={() => setMode('link')} title="L">{t.modeLink}</button>
          {#if p.settings.visualLayer}
            <button class:on={store.mode === 'visual' && !store.pickOrigins} class="vis" onclick={() => setMode('visual')} title="V">{t.modeVisual}</button>
          {/if}
        </div>
        <div class="seg">
          <button onclick={() => store.undo()} disabled={!store.canUndo} title="Ctrl/⌘ Z">{t.undo}</button>
          <button onclick={() => store.redo()} disabled={!store.canRedo} title="Ctrl/⌘ Shift Z">{t.redo}</button>
          <button onclick={() => store.deleteSelection()} disabled={!store.selected.length && !store.selectedLink} title="Delete">{t.deleteSel}</button>
        </div>
        <div class="seg plan">
          <button onclick={() => imageInput.click()} title={t.planPrivate}>{t.loadPlan}</button>
          {#if curImg}
            <label><input type="checkbox" checked={p.settings.planVisible} onchange={(e) => store.edit((pp) => { pp.settings.planVisible = (e.target as HTMLInputElement).checked; })} /> {t.showPlan}</label>
            <label>{t.planOpacity} <input type="range" min="0.05" max="1" step="0.05" value={p.settings.planOpacity} oninput={(e) => (store.project.settings.planOpacity = +(e.target as HTMLInputElement).value)} /></label>
          {/if}
        </div>
        <span class="hint" title={modeHint}>{modeHint}</span>
      </div>
    {:else if store.readonly && route !== 'embed'}
      <p class="ro-note">{t.editOnDesktop}</p>
    {/if}
    <ScenarioBar />

    <nav class="tabs" aria-label="Views">
      <button class:on={tab === 'plan'} onclick={() => (tab = 'plan')}>{t.planView}</button>
      <button class:on={tab === 'jgraph'} onclick={() => (tab = 'jgraph')}>{t.jgraphView}</button>
      <button class:on={tab === 'table'} onclick={() => (tab = 'table')}>{t.tableView}</button>
      <button class:on={tab === 'info'} onclick={() => (tab = 'info')}>{t.infoView}</button>
    </nav>

    {#if store.view === 'compare'}
      <CompareView {tab} />
    {:else}
    <main class="grid">
      <section class="pane plan-pane">
        <div class="pane-hd">
          <h2>{t.planView}</h2>
          <div class="ctl">
            <button onclick={() => planView.zoom(0.8)} aria-label={t.zoomIn}>+</button>
            <button onclick={() => planView.zoom(1.25)} aria-label={t.zoomOut}>−</button>
            <button onclick={() => planView.fit()}>{t.fit}</button>
          </div>
        </div>
        <FloorBar onloadimage={() => imageInput.click()} />
        <div class="canvas">
          <PlanView bind:this={planView} bind:svgEl={planSvg} />
          {#if pendingText}
            <div class="pending" role="status">
              <span>{pendingText}</span>
              <button onclick={() => (store.linkStart = null)}>{t.pendingCancel}</button>
            </div>
          {/if}
          {#if !p.nodes.length && !curImg && p.floors.length === 1}
            <div class="empty">
              <p>{t.emptyHint}</p>
              <p>
                {#if !store.readonly}<button onclick={() => imageInput.click()}>{t.loadPlan}</button>{/if}
                <button onclick={loadExample}>{t.loadExample}</button>
              </p>
              <p class="muted small">{t.planPrivate}</p>
            </div>
          {/if}
        </div>
        <AttributionLine />
      </section>

      <section class="pane j-pane">
        <div class="pane-hd">
          <h2>{t.jgraphView}<Help topic="jgraph" /></h2>
          <div class="ctl">
            <button class:on={store.pickOrigins} onclick={() => (store.pickOrigins = !store.pickOrigins)} title={t.pickOriginsHint}>{t.pickOrigins}</button>
            <Help topic="origins" />
            <label>{t.colourBy}
              <select value={p.settings.colourBy} onchange={(e) => store.edit((pp) => { pp.settings.colourBy = (e.target as HTMLSelectElement).value as typeof pp.settings.colourBy; })}>
                <option value="group">{t.colourGroup}</option>
                <option value="integration">{t.colourIntegration}</option>
                <option value="depth">{t.colourDepth}</option>
                {#if p.floors.length > 1}<option value="floor">{t.colourFloor}</option>{/if}
                <option value="none">{t.colourNone}</option>
              </select>
            </label>
            <button onclick={() => jView.zoom(0.8)} aria-label={t.zoomIn}>+</button>
            <button onclick={() => jView.zoom(1.25)} aria-label={t.zoomOut}>−</button>
            <button onclick={() => jView.fit()}>{t.fit}</button>
          </div>
        </div>
        <div class="notes">
          <span class:warn={!a.origins.length} class:ext={a.origins.length > 1}>{originNote}</span>
          {#if comps > 1}<span class="warn">{t.disconnected(comps)}</span>{/if}
          {#if p.nodes.length > LARGE}<span class="large" data-large>{t.largeGraph(p.nodes.length)}</span>{/if}
          {#if store.pickOrigins}<span class="pick">{t.pickOriginsHint}</span>{/if}
          <Legend />
        </div>
        <div class="canvas">
          <JGraphView bind:this={jView} bind:svgEl={jSvg} />
        </div>
      </section>

      <section class="pane table-pane" class:collapsed={!store.bottomOpen}>
        <div class="pane-hd">
          <button class="drawer" aria-expanded={store.bottomOpen} aria-controls="measures-table" onclick={() => store.toggleBottom('edit')}>
            <span class="chev" aria-hidden="true">{store.bottomOpen ? '▾' : '▸'}</span>
            <h2>{t.measures}</h2>
            <span class="muted small">{t.measuresCount(p.nodes.length)} · {store.bottomOpen ? t.hidePanel : t.showPanel}</span>
          </button>
        </div>
        {#if store.bottomOpen || (store.readonly && (!store.embed || tab === 'table'))}
          <div class="table-wrap" id="measures-table"><MeasuresTable /></div>
        {/if}
      </section>

      {#if route === 'embed' && store.selected.length === 1}<SpaceCard />{/if}
      <aside class="side">
        <Inspector />
        <SummaryPanel />
        <GroupsPanel />
        <VisualPanel />
      </aside>
    </main>
    {/if}
  </div>
  {#if showSamples && route === 'app'}
    <div class="sp-wrap" style:top="{topH}px"><SamplePanel onload={useSample} onclose={() => (showSamples = false)} /></div>
  {/if}
  {#if showRefs}<ReferencesPanel onclose={() => (showRefs = false)} />{/if}
{/if}

<style>
  .sp-wrap {
    position: fixed;
    left: 0;
    bottom: 0;
    width: min(430px, 100%);
    z-index: 25;
  }
  .app {
    height: 100vh;
    height: 100dvh;
    display: flex;
    flex-direction: column;
  }
  .top {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 8px 14px;
    border-bottom: 1px solid #111;
  }
  h1 {
    margin: 0;
    font: 18px var(--mono);
    letter-spacing: 0.02em;
  }
  h1 a {
    color: var(--accent);
    text-decoration: none;
  }
  .pname {
    border: 0;
    border-bottom: 1px dashed #bbb;
    font: 14px var(--mono);
    min-width: 0;
    flex: 1;
    max-width: 360px;
    background: transparent;
  }
  .top nav {
    margin-left: auto;
    display: flex;
    gap: 14px;
    align-items: center;
    font-size: 13px;
  }
  .menu {
    position: relative;
  }
  .menu summary {
    cursor: pointer;
    list-style: none;
  }
  .menu summary::-webkit-details-marker {
    display: none;
  }
  .menu summary::after {
    content: ' ▾';
    font-size: 10px;
  }
  .pop {
    position: absolute;
    right: 0;
    top: 22px;
    z-index: 30;
    background: #fff;
    border: 1px solid #111;
    display: flex;
    flex-direction: column;
    min-width: 230px;
    padding: 4px 0;
    box-shadow: 3px 3px 0 #0001;
  }
  .pop button {
    border: 0;
    background: none;
    text-align: left;
    padding: 5px 12px;
    font-size: 13px;
    cursor: pointer;
  }
  .pop button:hover {
    background: #fdf1e6;
  }
  .pop .sec {
    font: 11px var(--mono);
    color: var(--accent);
    padding: 6px 12px 2px;
  }
  .pop hr {
    border: 0;
    border-top: 1px solid #eee;
    margin: 4px 0;
  }
  .link {
    border: 0;
    background: none;
    padding: 0;
    font: inherit;
    color: inherit;
    cursor: pointer;
    text-decoration: underline;
  }
  .toolbar {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 6px 14px;
    border-bottom: 1px solid #ddd;
    flex-wrap: wrap;
    font-size: 13px;
  }
  .seg {
    display: flex;
    gap: 4px;
    align-items: center;
  }
  .seg label {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
  }
  .hint {
    color: #777;
    font-size: 12px;
    flex: 1;
    min-width: 140px;
    /* always two lines tall, so changing mode never moves the canvas */
    line-height: 1.35;
    height: 2.7em;
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  .ro-note {
    margin: 0;
    padding: 4px 14px;
    font-size: 12px;
    color: #777;
    border-bottom: 1px solid #eee;
  }
  .grid {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 1fr 1fr 310px;
    grid-template-rows: 1fr minmax(160px, 32%);
    grid-template-areas: 'plan j side' 'table table side';
  }
  .bottom-closed .grid {
    grid-template-rows: 1fr auto;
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
  .drawer h2 {
    margin: 0;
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
  .plan-pane {
    grid-area: plan;
  }
  .j-pane {
    grid-area: j;
  }
  .table-pane {
    grid-area: table;
    border-top: 1px solid #ddd;
  }
  .side {
    grid-area: side;
    overflow: auto;
    border-left: 1px solid #111;
    padding: 0 12px 20px;
  }
  .pane-hd {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 10px;
    gap: 8px;
    flex-wrap: wrap;
  }
  .pane-hd h2 {
    margin: 0;
  }
  .ctl {
    display: flex;
    gap: 4px;
    align-items: center;
    font-size: 12px;
    flex-wrap: wrap;
  }
  .ctl label {
    display: flex;
    gap: 4px;
    align-items: center;
  }
  .notes {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    padding: 0 10px 4px;
    font-size: 12px;
    color: #444;
    align-items: center;
  }
  .notes .warn {
    color: #a23b00;
  }
  .notes .ext {
    color: #111;
    border-left: 2px solid var(--accent);
    padding-left: 6px;
  }
  .notes .large {
    color: #8a5a00;
    border-left: 2px solid #d9a441;
    padding-left: 6px;
  }
  .notes .pick {
    color: var(--accent);
  }
  .canvas {
    position: relative;
    flex: 1;
    min-height: 0;
  }
  .table-wrap {
    flex: 1;
    min-height: 0;
  }
  .pending {
    position: absolute;
    left: 8px;
    right: 8px;
    top: 6px;
    display: flex;
    gap: 10px;
    align-items: center;
    background: #fff;
    border: 1px solid var(--accent);
    border-left-width: 4px;
    padding: 5px 8px;
    font-size: 12.5px;
    box-shadow: 2px 2px 0 #0001;
  }
  .pending span {
    flex: 1;
  }
  .empty {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 20px;
    pointer-events: none;
    font-size: 14px;
  }
  .empty button {
    pointer-events: auto;
  }
  .tabs {
    display: none;
  }

  /* --- embed: plan and J-graph only, a floating card for the selected space --- */
  .etop {
    padding: 4px 10px;
  }
  .etop h1 {
    font-size: 15px;
  }
  .ename {
    font: 13px var(--mono);
    color: #333;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .embed .grid {
    grid-template-columns: 1fr 1fr;
    grid-template-areas: 'plan j' 'table table';
    position: relative;
  }
  .embed .side {
    display: none;
  }

  @media (max-width: 760px) {
    .top {
      flex-wrap: wrap;
      gap: 8px;
    }
    .pname {
      order: 3;
      flex-basis: 100%;
      max-width: none;
    }
    .top nav {
      gap: 10px;
    }
    .tabs {
      display: flex;
      border-bottom: 1px solid #111;
    }
    .tabs button {
      flex: 1;
      border: 0;
      background: none;
      padding: 8px 0;
      font-size: 13px;
      border-bottom: 2px solid transparent;
    }
    .tabs button.on,
    .tabs button.on:hover {
      background: none;
      border-bottom-color: var(--accent);
      color: var(--accent);
    }
    .grid {
      display: block;
      position: relative;
    }
    .pane,
    .side {
      display: none;
      position: absolute;
      inset: 0;
      border: 0;
    }
    .app[data-tab='plan'] .plan-pane,
    .app[data-tab='jgraph'] .j-pane,
    .app[data-tab='table'] .table-pane {
      display: flex;
    }
    .app[data-tab='info'] .side {
      display: block;
    }
    .drawer {
      pointer-events: none;
    }
    .drawer .chev,
    .drawer .muted {
      display: none;
    }
  }
</style>
