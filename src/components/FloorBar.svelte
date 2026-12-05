<script lang="ts">
  import { store } from '../lib/state.svelte';
  import { t } from '../lib/strings';

  let { onloadimage }: { onloadimage: () => void } = $props();

  const p = $derived(store.project);
  const cur = $derived(store.currentFloor());
  const floor = $derived(p.floors.find((f) => f.id === cur));
  const idx = $derived(p.floors.findIndex((f) => f.id === cur));
  const many = $derived(p.floors.length > 1);
  let menu = $state<HTMLDetailsElement>();
  const close = () => menu?.removeAttribute('open');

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
        <button role="tab" class="tab" class:on={f.id === cur} class:waiting={!!store.linkStart && f.id !== cur} aria-selected={f.id === cur} onclick={() => (store.activeFloor = f.id)} ondblclick={rename}>{f.name}</button>
      {/each}
    {/if}
    {#if !store.readonly}
      <span class="tools">
        <button class="small" onclick={add} title={t.addFloor}>+ {t.addFloor}</button>
        {#if floor?.imageId}
          <button class="small" onclick={() => store.startCrop()}>{t.crop}</button>
        {/if}
        {#if many || p.images.length}
          <details class="menu" bind:this={menu}>
            <summary class="small">{t.floorMenu}: {floor?.name} ▾</summary>
            <div class="pop">
              {#if many}
                <button onclick={() => { rename(); close(); }}>{t.renameFloor}…</button>
                <p class="note">{t.floorOrderNote}</p>
                <button onclick={() => store.moveFloor(cur, 1)} disabled={idx === p.floors.length - 1}>↑ {t.floorUp}</button>
                <button onclick={() => store.moveFloor(cur, -1)} disabled={idx === 0}>↓ {t.floorDown}</button>
                <hr />
              {/if}
              <label>{t.image}
                <select value={floor?.imageId ?? ''} onchange={(e) => { chooseImage(e); close(); }}>
                  <option value="">{t.noImage}</option>
                  {#each p.images as im, i (im.id)}<option value={im.id}>{t.imageN(i + 1)} ({im.width}×{im.height})</option>{/each}
                  <option value="__new">{t.loadNewImage}</option>
                </select>
              </label>
              {#if many}
                <hr />
                <button class="danger" onclick={() => { close(); remove(); }}>{t.deleteFloor}…</button>
              {/if}
            </div>
          </details>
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
  .tab.waiting {
    border-color: var(--accent);
    border-style: dashed;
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
  .menu {
    position: relative;
  }
  .menu summary {
    list-style: none;
    cursor: pointer;
    display: inline-block;
  }
  .menu summary::-webkit-details-marker {
    display: none;
  }
  .pop {
    position: absolute;
    left: 0;
    top: 22px;
    z-index: 30;
    background: #fff;
    border: 1px solid #111;
    min-width: 240px;
    padding: 4px 0;
    display: flex;
    flex-direction: column;
    box-shadow: 3px 3px 0 #0001;
  }
  .pop button {
    border: 0;
    text-align: left;
    padding: 4px 12px;
    font-size: 12.5px;
  }
  .pop button:hover:not(:disabled) {
    background: #fdf1e6;
  }
  .pop label {
    display: flex;
    gap: 6px;
    align-items: center;
    padding: 4px 12px;
    font-size: 12.5px;
  }
  .pop select {
    font-size: 12px;
    flex: 1;
  }
  .pop hr {
    border: 0;
    border-top: 1px solid #eee;
    margin: 4px 0;
    width: 100%;
  }
  .note {
    margin: 2px 12px;
    font-size: 11px;
    color: #777;
  }
  .danger {
    color: #a23b00;
  }
  .hint {
    color: var(--accent);
    margin-right: 6px;
  }
</style>
