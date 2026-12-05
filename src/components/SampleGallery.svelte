<script lang="ts">
  import { onMount } from 'svelte';
  import { fetchManifest, loadSample, samplesBase, type SampleManifest, type SampleRecord, type SampleStart } from '../lib/samples';
  import { t } from '../lib/strings';

  let { onload }: { onload: (p: Awaited<ReturnType<typeof loadSample>>) => void } = $props();

  let manifest = $state<SampleManifest | null>(null);
  let error = $state('');
  let busy = $state<string | null>(null);
  let cat = $state('all');
  let level = $state('all');
  const colourOf = (id: string) => manifest?.categories.find((c) => c.id === id)?.color ?? '#777777';

  onMount(async () => {
    try {
      manifest = await fetchManifest();
    } catch {
      error = t.samplesError;
    }
  });

  // only categories that actually have samples, so a new adapter needs no app change
  const cats = $derived(manifest ? manifest.categories.filter((c) => manifest!.samples.some((s) => s.category === c.id)) : []);
  const inCat = $derived(manifest ? manifest.samples.filter((s) => cat === 'all' || s.category === cat) : []);
  const levelsHere = $derived(['beginner', 'intermediate', 'advanced'].filter((l) => inCat.some((s) => s.level === l)));
  const shown = $derived(inCat.filter((s) => level === 'all' || s.level === level));

  async function open(s: SampleRecord, start: SampleStart) {
    busy = s.id + start;
    try {
      onload(await loadSample(s, start));
    } catch {
      alert(t.sampleLoadError);
    } finally {
      busy = null;
    }
  }
</script>

<div class="lib">
  <header>
    <h1><a href="#/">{t.appTitle}</a></h1>
    <nav><a href="#/app">{t.back}</a> <a href="#/methods">{t.methods}</a></nav>
  </header>
  <h2>{t.samplesTitle}</h2>
  <p class="lead">{t.samplesLead}</p>

  {#if error}
    <p class="warn">{error}</p>
  {:else if !manifest}
    <p class="muted">{t.samplesLoading}</p>
  {:else}
    <div class="filters">
      {#if cats.length > 1}
        <div class="chips" role="tablist" aria-label={t.samples}>
          <button role="tab" class:on={cat === 'all'} aria-selected={cat === 'all'} onclick={() => { cat = 'all'; level = 'all'; }}>{t.allCategories}</button>
          {#each cats as c (c.id)}
            <button
              role="tab"
              class="cat-chip"
              class:on={cat === c.id}
              aria-selected={cat === c.id}
              style:--c={c.color ?? '#777'}
              onclick={() => { cat = c.id; level = 'all'; }}
            ><span class="dot"></span>{c.title} <span class="n">{manifest.samples.filter((s) => s.category === c.id).length}</span></button>
          {/each}
        </div>
      {/if}
      {#if levelsHere.length > 1}
        <div class="chips levels" role="tablist" aria-label="Level">
          <button role="tab" class:on={level === 'all'} aria-selected={level === 'all'} onclick={() => (level = 'all')}>{t.allLevels}</button>
          {#each levelsHere as l (l)}
            <button role="tab" class:on={level === l} aria-selected={level === l} onclick={() => (level = l)}>{t.levels[l]}</button>
          {/each}
        </div>
      {/if}
      <span class="count muted">{t.shownOf(shown.length, manifest.samples.length)}</span>
    </div>
    <ul class="grid">
      {#each shown as s (s.id)}
        <li class="card" data-sample={s.id} style:--c={colourOf(s.category)}>
          <img src={samplesBase() + s.thumbnail} alt="" loading="lazy" />
          <div class="body">
            <span class="tagline">
              <span class="cat">{manifest.categories.find((c) => c.id === s.category)?.title}</span>
              {#if s.level}<span class="lvl">{t.levels[s.level]}</span>{/if}
            </span>
            <h3>{s.title}</h3>
            {#if s.description}<p class="desc">{s.description}</p>{/if}
            <p class="stats">
              {#if s.stats.spaces}{t.sampleStats(s.stats.spaces, s.stats.links, s.stats.floors)} · <span class="badge">{t.withGraph}</span>
              {:else}<span class="badge">{t.drawYourself}</span>{#if s.rootHint} · {s.rootHint}{/if}{/if}
            </p>
            <p class="attr">
              {s.attribution}
              {#if s.source.url}<a href={s.source.url} target="_blank" rel="noopener">{t.sourceLink} ↗</a>{/if}
            </p>
            <div class="btns">
              {#if s.stats.spaces}
                <button class="primary" disabled={!!busy} onclick={() => open(s, 'graph')}>{busy === s.id + 'graph' ? '…' : t.startFromGraph}</button>
              {/if}
              <button class:primary={!s.stats.spaces} disabled={!!busy} onclick={() => open(s, 'blank')}>{busy === s.id + 'blank' ? '…' : t.startBlank}</button>
            </div>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .lib {
    max-width: 1080px;
    margin: 0 auto;
    padding: 18px 24px 80px;
    font-size: 15px;
    line-height: 1.5;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    border-bottom: 1px solid #111;
    padding-bottom: 8px;
  }
  header h1 {
    margin: 0;
    font: 22px var(--mono);
  }
  header h1 a {
    color: var(--accent);
    text-decoration: none;
  }
  header nav {
    display: flex;
    gap: 16px;
    font-size: 14px;
  }
  h2 {
    font-size: 18px;
    margin-top: 24px;
  }
  .lead {
    max-width: 680px;
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 18px;
    margin: 14px 0;
  }
  .chips {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .chips button {
    font: 12.5px var(--mono);
    border-color: #bbb;
  }
  .cat-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border-color: var(--c) !important;
    color: var(--c);
  }
  .cat-chip .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--c);
  }
  .cat-chip .n {
    opacity: 0.7;
  }
  .cat-chip.on,
  .cat-chip.on:hover {
    background: var(--c);
    color: #fff;
  }
  .cat-chip.on .dot {
    background: #fff;
  }
  .levels button {
    font-size: 11.5px;
    padding: 2px 8px;
  }
  .count {
    font-size: 12px;
  }
  .grid {
    list-style: none;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 18px;
  }
  .card {
    border: 1px solid #ddd;
    border-top: 4px solid var(--c);
    display: flex;
    flex-direction: column;
  }
  .card img {
    width: 100%;
    aspect-ratio: 16 / 10;
    object-fit: contain;
    background: #fff;
    border-bottom: 1px solid #eee;
  }
  .body {
    padding: 10px 12px 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex: 1;
  }
  .tagline {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .cat {
    font: 11px var(--mono);
    color: #fff;
    background: var(--c);
    padding: 1px 6px;
  }
  .lvl {
    font: 11px var(--mono);
    color: var(--c);
    border: 1px solid var(--c);
    padding: 0 5px;
  }
  h3 {
    margin: 0;
    font-size: 15px;
  }
  .desc,
  .stats,
  .attr {
    margin: 0;
    font-size: 12.5px;
  }
  .stats {
    font-family: var(--mono);
    color: #333;
  }
  .badge {
    color: var(--accent);
  }
  .attr {
    color: #666;
    font-size: 11.5px;
  }
  .btns {
    display: flex;
    gap: 6px;
    margin-top: auto;
    padding-top: 8px;
  }
  .primary {
    background: #111;
    color: #fff;
  }
  .primary:hover:not(:disabled) {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .warn {
    color: #a23b00;
  }
</style>
