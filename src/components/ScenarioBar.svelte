<script lang="ts">
  import { store } from '../lib/state.svelte';
  import { t } from '../lib/strings';
  import Help from './Help.svelte';

  const list = $derived(store.scenarios);
  const active = $derived(list.find((s) => s.id === store.activeScenarioId) ?? list[0]);

  function duplicate() {
    store.duplicateScenario(t.newScenarioName(list.length + 1));
  }
  function rename() {
    const name = prompt(t.renamePrompt, active.name);
    if (name) store.renameScenario(active.id, name);
  }
  function remove() {
    if (confirm(t.confirmDeleteScenario(active.name))) store.deleteScenario(active.id);
  }
  function compare() {
    if (store.view === 'compare') {
      store.view = 'edit';
      return;
    }
    if (store.compareA === store.compareB) {
      // A = the first scenario (usually Base); B = the one being edited, or the next one
      const first = list[0].id;
      store.compareA = first;
      store.compareB = store.activeScenarioId !== first ? store.activeScenarioId : list[1].id;
    }
    store.view = 'compare';
  }
</script>

<div class="bar" role="tablist" aria-label={t.scenarios}>
  <span class="lbl">{t.scenario}</span>
  {#each list as s (s.id)}
    <button
      role="tab"
      class="tab"
      class:on={s.id === store.activeScenarioId && store.view === 'edit'}
      aria-selected={s.id === store.activeScenarioId}
      onclick={() => {
        store.switchScenario(s.id);
        store.view = 'edit';
      }}
      ondblclick={rename}>{s.name}</button
    >
  {/each}
  {#if !store.readonly}
    <button class="small" onclick={duplicate} title={t.newScenario}>+ {t.newScenario}</button>
    <button class="small" onclick={rename} title={t.renameScenario}>{t.renameScenario}</button>
    {#if list.length > 1}<button class="small" onclick={remove}>{t.deleteScenario}</button>{/if}
  {/if}
  <span class="sep"></span>
  {#if list.length > 1}
    <button class:on={store.view === 'compare'} onclick={compare}>{store.view === 'compare' ? t.backToEdit : t.compare}</button>
  {:else}
    <span class="muted small hint">{t.compareHint}</span>
  {/if}
  <Help topic="compare" />
</div>

<style>
  .bar {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 14px;
    border-bottom: 1px solid #ddd;
    flex-wrap: wrap;
    font-size: 12.5px;
  }
  .lbl {
    font-family: var(--mono);
    color: var(--accent);
    margin-right: 6px;
    font-size: 12px;
  }
  .tab {
    border-color: #bbb;
    font-family: var(--mono);
  }
  .small {
    border-color: transparent;
    color: #555;
  }
  .sep {
    flex: 1;
  }
  .hint {
    margin-right: 4px;
  }
</style>
