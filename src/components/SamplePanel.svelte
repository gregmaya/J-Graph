<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { fetchManifest, loadSample, samplesBase, type SampleManifest, type SampleRecord, type SampleStart } from '../lib/samples';
  import { t } from '../lib/strings';

  let { onload, onclose }: { onload: (p: Awaited<ReturnType<typeof loadSample>>) => void; onclose: () => void } = $props();

  let manifest = $state<SampleManifest | null>(null);
  let error = $state('');
  let busy = $state<string | null>(null);
  let q = $state('');
  let cat = $state('all');
  let level = $state('all');
  let picked = $state<SampleRecord | null>(null);
  let search = $state<HTMLInputElement>();

  onMount(async () => {
    try {
      manifest = await fetchManifest();
    } catch {
      error = t.samplesError;
    }
    await tick();
    search?.focus();
  });

  const cats = $derived(manifest ? manifest.categories.filter((c) => manifest!.samples.some((s) => s.category === c.id)) : []);
  const words = $derived(q.trim().toLowerCase().split(/\s+/).filter(Boolean));
  const matches = (s: SampleRecord) => {
    const hay = `${s.title} ${s.description ?? ''} ${(s.tags ?? []).join(' ')} ${s.source.name}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  };
  const shown = $derived(
    manifest
      ? manifest.samples.filter((s) => (cat === 'all' || s.category === cat) && (level === 'all' || s.level === level) && matches(s))
      : [],
  );
  const groups = $derived(cats.map((c) => ({ c, items: shown.filter((s) => s.category === c.id) })).filter((g) => g.items.length));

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

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<aside class="panel-s" aria-label={t.samplesTitle}>
  <header>
    <h2>{t.samplesTitle}</h2>
    <button class="x" onclick={onclose} aria-label={t.close}>×</button>
  </header>
  <p class="lead">{t.samplesLead}</p>

  {#if error}
    <p class="warn">{error}</p>
  {:else if !manifest}
    <p class="muted">{t.samplesLoading}</p>
  {:else}
    <div class="filters">
      <input bind:this={search} type="search" placeholder={t.searchSamples} aria-label={t.searchSamples} bind:value={q} />
      <div class="chips" role="tablist" aria-label={t.samples}>
        <button role="tab" class:on={cat === 'all'} aria-selected={cat === 'all'} onclick={() => (cat = 'all')}>{t.allCategories}</button>
        {#each cats as c (c.id)}
          <button role="tab" class="cat-chip" class:on={cat === c.id} aria-selected={cat === c.id} style:--c={c.color ?? '#777'} onclick={() => (cat = c.id)}>
            <span class="dot"></span>{c.title}
          </button>
        {/each}
      </div>
      <label class="lv">
        <select bind:value={level} aria-label={t.levelLabel}>
          <option value="all">{t.allLevels}</option>
          {#each ['beginner', 'intermediate', 'advanced'] as l (l)}<option value={l}>{t.levels[l]}</option>{/each}
        </select>
        <span class="muted">{t.shownOf(shown.length, manifest.samples.length)}</span>
      </label>
    </div>

    <div class="list" role="listbox" aria-label={t.samples}>
      {#each groups as g (g.c.id)}
        <h3 style:--c={g.c.color ?? '#777'}><span class="dot"></span>{g.c.title} <span class="n">{g.items.length}</span></h3>
        {#each g.items as s (s.id)}
          <button
            role="option"
            aria-selected={picked?.id === s.id}
            class="row"
            class:on={picked?.id === s.id}
            data-sample={s.id}
            style:--c={g.c.color ?? '#777'}
            onclick={() => (picked = s)}
            ondblclick={() => open(s, s.stats.spaces ? 'graph' : 'blank')}
          >
            <span class="title">{s.title}</span>
            <span class="meta">{s.stats.spaces ? s.stats.spaces : '–'}{#if s.level} · {t.levels[s.level].slice(0, 3)}{/if}</span>
          </button>
        {/each}
      {:else}
        <p class="muted">{t.noSamplesMatch}</p>
      {/each}
    </div>

    {#if picked}
      {@const s = picked}
      <div class="preview" data-preview={s.id}>
        <img src={samplesBase() + s.thumbnail} alt="" />
        <div>
          <strong>{s.title}</strong>
          {#if s.description}<p>{s.description}</p>{/if}
          <p class="stats">
            {#if s.stats.spaces}{t.sampleStats(s.stats.spaces, s.stats.links, s.stats.floors)} · <span class="badge">{t.withGraph}</span>
            {:else}<span class="badge">{t.drawYourself}</span>{/if}
          </p>
          {#if s.stats.spaces > 50}<p class="large">{t.largeSample}</p>{/if}
          <p class="attr">{s.attribution}</p>
          <div class="btns">
            {#if s.stats.spaces}
              <button class="primary" disabled={!!busy} onclick={() => open(s, 'graph')}>{busy === s.id + 'graph' ? '…' : t.startFromGraph}</button>
            {/if}
            {#if s.images.length}
              <!-- a relational sample has no plan to draw over, so no blank start -->
              <button class:primary={!s.stats.spaces} disabled={!!busy} onclick={() => open(s, 'blank')}>{busy === s.id + 'blank' ? '…' : t.startBlank}</button>
            {/if}
          </div>
        </div>
      </div>
    {/if}
  {/if}
</aside>

<style>
  .panel-s {
    position: absolute;
    inset: 0 auto 0 0;
    width: min(430px, 100%);
    z-index: 25;
    background: #fff;
    border-right: 1px solid #111;
    box-shadow: 4px 0 0 #0000000d;
    display: flex;
    flex-direction: column;
    padding: 8px 12px 10px;
    font-size: 13px;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  h2 {
    margin: 4px 0;
  }
  .x {
    border: 0;
    background: none;
    font-size: 18px;
    padding: 0 4px;
  }
  .lead {
    margin: 0 0 8px;
    color: #555;
    font-size: 12px;
  }
  .filters {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-bottom: 6px;
    border-bottom: 1px solid #eee;
  }
  input[type='search'] {
    width: 100%;
    padding: 4px 6px;
    font-size: 13px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .chips button {
    font: 11.5px var(--mono);
    padding: 1px 7px;
    border-color: #bbb;
  }
  .cat-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border-color: var(--c) !important;
    color: var(--c);
  }
  .cat-chip.on,
  .cat-chip.on:hover {
    background: var(--c);
    color: #fff;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--c);
    display: inline-block;
  }
  .cat-chip.on .dot {
    background: #fff;
  }
  .lv {
    display: flex;
    gap: 8px;
    align-items: center;
    font-size: 12px;
  }
  .list {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 4px 0;
  }
  h3 {
    font: 11.5px var(--mono);
    color: var(--c);
    margin: 10px 0 2px;
    display: flex;
    align-items: center;
    gap: 6px;
    position: sticky;
    top: 0;
    background: #fff;
    padding: 2px 0;
  }
  h3 .n {
    color: #999;
  }
  .row {
    display: flex;
    width: 100%;
    justify-content: space-between;
    gap: 8px;
    border: 0;
    border-left: 3px solid transparent;
    background: none;
    text-align: left;
    padding: 3px 6px;
    font-size: 12.5px;
    cursor: pointer;
  }
  .row:hover {
    background: #f6f6f6;
    color: #111;
  }
  .row.on,
  .row.on:hover {
    border-left-color: var(--c);
    background: #f3f3f3;
    color: #111;
  }
  .title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    font-family: var(--mono);
    color: #777;
    font-size: 11px;
    white-space: nowrap;
  }
  .preview {
    border-top: 1px solid #111;
    padding-top: 8px;
    display: grid;
    grid-template-columns: 120px 1fr;
    gap: 10px;
  }
  .preview img {
    width: 120px;
    aspect-ratio: 4 / 3;
    object-fit: contain;
    border: 1px solid #eee;
  }
  .preview p {
    margin: 3px 0;
    font-size: 12px;
  }
  .stats {
    font-family: var(--mono);
  }
  .badge {
    color: var(--accent);
  }
  .large {
    color: #8a5a00;
  }
  .attr {
    color: #777;
    font-size: 11px !important;
  }
  .btns {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-top: 6px;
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
