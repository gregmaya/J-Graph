<script lang="ts">
  import { store } from '../lib/state.svelte';
  import { t } from '../lib/strings';
  const p = $derived(store.project);

  function rename(id: string, name: string) {
    if (!name.trim()) return;
    store.edit((pp) => {
      const g = pp.groups.find((x) => x.id === id);
      if (g) g.name = name.trim();
    });
  }
  function recolour(id: string, color: string) {
    store.edit((pp) => {
      const g = pp.groups.find((x) => x.id === id);
      if (g) g.color = color;
    });
  }
  const count = (gid: string) => p.nodes.filter((n) => n.group === gid).length;
</script>

<section class="panel">
  <h2>{t.groups}</h2>
  {#each p.groups as g (g.id)}
    <div class="g">
      <input type="color" value={g.color} disabled={store.readonly} onchange={(e) => recolour(g.id, (e.target as HTMLInputElement).value)} aria-label="Colour" />
      <input class="name" value={g.name} disabled={store.readonly} onchange={(e) => rename(g.id, (e.target as HTMLInputElement).value)} aria-label="Name" />
      <button class="cnt" onclick={() => store.selectGroup(g.id)} title={t.selectMembers} aria-label={`${t.selectMembers}: ${g.name}`}>{count(g.id)}</button>
      {#if !store.readonly && store.selected.length}
        <button class="as" onclick={() => store.assignGroup(store.selected, g.id)} title={t.assignSelection(store.selected.length)}>← {store.selected.length}</button>
      {/if}
      {#if !store.readonly}
        <button class="rm" onclick={() => store.removeGroup(g.id)} aria-label={t.removeGroup} title={t.removeGroup}>×</button>
      {/if}
    </div>
  {/each}
  {#if !store.readonly}
    <div class="foot">
      <button onclick={() => store.addGroup()}>+ {t.addGroup}</button>
      {#if store.selected.length && p.nodes.some((n) => store.selected.includes(n.id) && n.group)}
        <button class="as" onclick={() => store.assignGroup(store.selected, null)}>{t.noGroup} ← {store.selected.length}</button>
      {/if}
    </div>
    <p class="muted small">{t.boxSelectHint}</p>
  {/if}
</section>

<style>
  .g {
    display: flex;
    gap: 6px;
    align-items: center;
    margin-bottom: 4px;
  }
  input[type='color'] {
    width: 22px;
    height: 20px;
    padding: 0;
    border: 1px solid #111;
    background: none;
  }
  .name {
    flex: 1;
    min-width: 0;
  }
  .cnt {
    font-family: var(--mono);
    font-size: 11px;
    color: #777;
    min-width: 2.4em;
    text-align: right;
    border: 0;
    padding: 0 2px;
    text-decoration: underline dotted;
  }
  .as {
    font-family: var(--mono);
    font-size: 11px;
    padding: 1px 6px;
    border-color: var(--accent);
    color: var(--accent);
  }
  .foot {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .rm {
    border: 0;
    background: none;
    cursor: pointer;
    font-size: 15px;
    padding: 0 4px;
  }
</style>
