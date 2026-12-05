<script lang="ts" module>
  let openTopic = $state<number | null>(null);
  let counter = 0;
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import { help } from '../lib/help';
  import { references } from '../lib/references';
  import { t } from '../lib/strings';

  let { topic }: { topic: string } = $props();
  const h = $derived(help[topic]);
  const uid = ++counter;
  const open = $derived(openTopic === uid);
  let btn: HTMLButtonElement;
  let pop = $state<HTMLDivElement>();
  let pos = $state({ left: 0, top: 0 });

  function toggle() {
    if (open) {
      openTopic = null;
      return;
    }
    const b = btn.getBoundingClientRect();
    const w = Math.min(320, window.innerWidth - 16);
    pos = { left: Math.max(8, Math.min(b.left - 8, window.innerWidth - w - 8)), top: b.bottom + 6 };
    openTopic = uid;
    // if it would run off the bottom, open it above the button instead
    tick().then(() => {
      if (!pop) return;
      const h = pop.offsetHeight;
      if (pos.top + h > window.innerHeight - 8) pos = { ...pos, top: Math.max(8, b.top - 6 - h) };
    });
  }

  function onWindowDown(e: PointerEvent) {
    if (open && !(e.target as Element).closest?.('.help-pop, .help-btn')) openTopic = null;
  }
  function onKey(e: KeyboardEvent) {
    if (open && e.key === 'Escape') openTopic = null;
  }
</script>

<svelte:window onpointerdown={onWindowDown} onkeydown={onKey} />

<button bind:this={btn} class="help-btn" class:on={open} onclick={toggle} aria-expanded={open} aria-label={`Explain: ${h.title}`} title={h.title}>?</button>
{#if open}
  <div bind:this={pop} class="help-pop" role="dialog" aria-label={h.title} style:left="{pos.left}px" style:top="{pos.top}px">
    <div class="hd">
      <strong>{h.title}</strong>
      <button class="x" onclick={() => (openTopic = null)} aria-label={t.close}>×</button>
    </div>
    <p>{h.body}</p>
    {#each h.cite as c (c)}
      <p class="cite">{references.find((r) => r.key === c)?.text}</p>
    {/each}
  </div>
{/if}

<style>
  .help-btn {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    border: 1px solid #999;
    background: #fff;
    color: #555;
    font: 10px/14px var(--mono);
    padding: 0;
    cursor: pointer;
    vertical-align: middle;
    margin-left: 4px;
  }
  .help-btn:hover,
  .help-btn.on {
    border-color: var(--accent);
    color: var(--accent);
  }
  .help-pop {
    position: fixed;
    z-index: 50;
    width: min(320px, calc(100vw - 16px));
    background: #fff;
    border: 1px solid #111;
    padding: 10px 12px;
    font-size: 13px;
    line-height: 1.45;
    box-shadow: 3px 3px 0 #0001;
    max-height: calc(100vh - 16px);
    overflow-y: auto;
    /* popups sit inside table cells: don't inherit their no-wrap, alignment or fonts */
    white-space: normal;
    overflow-wrap: break-word;
    font-family: var(--sans);
    font-style: normal;
    text-align: left;
    font-weight: normal;
    text-transform: none;
    letter-spacing: 0;
    color: #111;
  }
  .hd {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-bottom: 4px;
  }
  .hd strong {
    color: var(--accent);
    font-family: var(--mono);
    font-size: 12px;
  }
  .x {
    border: 0;
    background: none;
    font-size: 16px;
    cursor: pointer;
  }
  p {
    margin: 4px 0;
  }
  .cite {
    color: #555;
    font-size: 11.5px;
  }
</style>
