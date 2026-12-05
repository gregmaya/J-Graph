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
      <span class="n">{count(g.id)}</span>
      {#if !store.readonly}
        <button class="rm" onclick={() => store.removeGroup(g.id)} aria-label={t.removeGroup} title={t.removeGroup}>×</button>
      {/if}
    </div>
  {/each}
  {#if !store.readonly}
    <button onclick={() => store.addGroup()}>+ {t.addGroup}</button>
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
  .n {
    font-family: var(--mono);
    font-size: 11px;
    color: #777;
    width: 2em;
    text-align: right;
  }
  .rm {
    border: 0;
    background: none;
    cursor: pointer;
    font-size: 15px;
    padding: 0 4px;
  }
</style>
