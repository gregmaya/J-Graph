<script lang="ts">
  import { store } from '../lib/state.svelte';
  import { t } from '../lib/strings';

  let { onloadimage }: { onloadimage: () => void } = $props();

  const p = $derived(store.project);
  const cur = $derived(store.currentFloor());
  const floor = $derived(p.floors.find((f) => f.id === cur));
  const idx = $derived(p.floors.findIndex((f) => f.id === cur));
  const many = $derived(p.floors.length > 1);

  function add() {
    store.addFloor(t.newFloorName(p.floors.length + 1));
  }
  function rename() {
    if (!floor) return;
    const name = prompt(t.renameFloorPrompt, floor.name);
    if (name) store.renameFloor(floor.id, name);
  }
  function remove() {
    if (!floor) return;
    if (confirm(t.confirmDeleteFloor(floor.name, store.spacesOnFloor(floor.id)))) store.deleteFloor(floor.id);
  }
  function chooseImage(e: Event) {
    const v = (e.target as HTMLSelectElement).value;
    if (v === '__new') {
      (e.target as HTMLSelectElement).value = floor?.imageId ?? '';
      onloadimage();
    } else store.useImage(cur, v || null);
  }
</script>

<div class="floors" role="tablist" aria-label={t.floors}>
  {#if store.cropping}
    <span class="hint">{t.cropHint}</span>
    <button class="on" onclick={() => store.finishCrop(true)}>{t.cropDone}</button>
    <button
      onclick={() => {
        const img = p.images.find((i) => i.id === floor?.imageId);
        if (img) store.cropDraft = { x: 0, y: 0, w: img.width, h: img.height };
      }}>{t.cropReset}</button
    >
    <button onclick={() => store.finishCrop(false)}>{t.cropCancel}</button>
  {:else}
    {#if many}
      <!-- top floor first, as in a section -->
      {#each [...p.floors].reverse() as f (f.id)}
        <button role="tab" class="tab" class:on={f.id === cur} aria-selected={f.id === cur} onclick={() => (store.activeFloor = f.id)} ondblclick={rename}>{f.name}</button>
      {/each}
    {/if}
    {#if !store.readonly}
      <span class="tools">
        <button class="small" onclick={add} title={t.addFloor}>+ {t.addFloor}</button>
        {#if many}
          <button class="small" onclick={rename}>{t.renameFloor}</button>
          <button class="small icon" onclick={() => store.moveFloor(cur, 1)} disabled={idx === p.floors.length - 1} title={t.floorUp} aria-label={t.floorUp}>↑</button>
          <button class="small icon" onclick={() => store.moveFloor(cur, -1)} disabled={idx === 0} title={t.floorDown} aria-label={t.floorDown}>↓</button>
          <button class="small" onclick={remove}>{t.deleteFloor}</button>
        {/if}
        {#if p.images.length && (many || p.images.length > 1)}
          <label class="small">{t.image}
            <select value={floor?.imageId ?? ''} onchange={chooseImage}>
              <option value="">{t.noImage}</option>
              {#each p.images as im, i (im.id)}<option value={im.id}>{t.imageN(i + 1)} ({im.width}×{im.height})</option>{/each}
              <option value="__new">{t.loadNewImage}</option>
            </select>
          </label>
        {/if}
        {#if floor?.imageId}
          <button class="small" onclick={() => store.startCrop()}>{t.crop}</button>
        {/if}
      </span>
    {/if}
  {/if}
</div>

<style>
  .floors {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
    padding: 0 10px 4px;
    font-size: 12px;
  }
  .tab {
    font-family: var(--mono);
    border-color: #bbb;
    font-size: 12px;
    padding: 2px 8px;
  }
  .tools {
    display: flex;
    gap: 2px;
    align-items: center;
    flex-wrap: wrap;
  }
  .small {
    border-color: transparent;
    color: #555;
    font-size: 12px;
    padding: 2px 6px;
  }
  .icon {
    padding: 2px 4px;
  }
  label.small {
    display: flex;
    gap: 4px;
    align-items: center;
  }
  label select {
    font-size: 12px;
  }
  .hint {
    color: var(--accent);
    margin-right: 6px;
  }
</style>
