<script lang="ts">
  import { onMount } from 'svelte';
  import { fetchManifest, loadSample, samplesBase, type SampleManifest, type SampleRecord, type SampleStart } from '../lib/samples';
  import { t } from '../lib/strings';

  let { onload }: { onload: (p: Awaited<ReturnType<typeof loadSample>>) => void } = $props();

  let manifest = $state<SampleManifest | null>(null);
  let error = $state('');
  let busy = $state<string | null>(null);
  let cat = $state('all');

  onMount(async () => {
    try {
      manifest = await fetchManifest();
    } catch {
      error = t.samplesError;
    }
  });

  // only categories that actually have samples, so a new adapter needs no app change
  const cats = $derived(manifest ? manifest.categories.filter((c) => manifest!.samples.some((s) => s.category === c.id)) : []);
  const shown = $derived(manifest ? manifest.samples.filter((s) => cat === 'all' || s.category === cat) : []);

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
    {#if cats.length > 1}
      <div class="chips" role="tablist" aria-label={t.samples}>
        <button role="tab" class:on={cat === 'all'} aria-selected={cat === 'all'} onclick={() => (cat = 'all')}>{t.allCategories}</button>
        {#each cats as c (c.id)}
          <button role="tab" class:on={cat === c.id} aria-selected={cat === c.id} onclick={() => (cat = c.id)}>{c.title}</button>
        {/each}
      </div>
    {/if}
    <ul class="grid">
      {#each shown as s (s.id)}
        <li class="card" data-sample={s.id}>
          <img src={samplesBase() + s.thumbnail} alt="" loading="lazy" />
          <div class="body">
            <span class="cat">{manifest.categories.find((c) => c.id === s.category)?.title}</span>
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
  .chips {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin: 14px 0;
  }
  .chips button {
    font: 12.5px var(--mono);
    border-color: #bbb;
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
  .cat {
    font: 11px var(--mono);
    color: var(--accent);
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
