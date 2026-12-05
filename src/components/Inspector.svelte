<script lang="ts">
  import { store } from '../lib/state.svelte';
  import { fmt } from '../lib/format';
  import { t } from '../lib/strings';
  import Help from './Help.svelte';
  import { floorOf } from '../lib/graph';

  const p = $derived(store.project);
  const one = $derived(store.selected.length === 1 ? p.nodes.find((n) => n.id === store.selected[0]) : undefined);
  const m = $derived(one ? store.analysis.nodes.get(one.id) : undefined);
  const nbrs = $derived(
    one
      ? [...(store.analysis.adj.get(one.id) ?? [])]
          .map((id) => {
            const n = p.nodes.find((x) => x.id === id);
            return n && p.floors.length > 1 && floorOf(p, n) !== floorOf(p, one) ? `${n.label}↕` : store.label(id);
          })
          .sort()
      : [],
  );

  let labelDraft = $state('');
  $effect(() => {
    labelDraft = one?.label ?? '';
  });

  function commitLabel() {
    if (!one) return;
    const v = labelDraft.trim();
    if (!v || v === one.label) {
      labelDraft = one.label;
      return;
    }
    const id = one.id;
    store.edit((pp) => {
      const n = pp.nodes.find((x) => x.id === id);
      if (n) n.label = v;
    });
  }

  const many = $derived(p.floors.length > 1);
  const floorName = (id: string) => p.floors.find((f) => f.id === id)?.name ?? '';
  // spaces on other floors that this one could be linked to (a stair or a lift)
  const otherFloorSpaces = $derived(
    one && many
      ? p.floors
          .filter((f) => f.id !== floorOf(p, one))
          .map((f) => ({ f, nodes: p.nodes.filter((n) => floorOf(p, n) === f.id && !store.hasLink(one.id, n.id, 'access')) }))
          .filter((x) => x.nodes.length)
      : [],
  );
  function linkAcross(e: Event, kind: 'access' | 'visual' = 'access') {
    const el = e.target as HTMLSelectElement;
    if (one && el.value) store.addLink(one.id, el.value, kind);
    el.selectedIndex = 0;
  }
  const otherFloorVisual = $derived(
    one && many && p.settings.visualLayer
      ? p.floors
          .filter((f) => f.id !== floorOf(p, one))
          .map((f) => ({ f, nodes: p.nodes.filter((n) => floorOf(p, n) === f.id && !store.hasLink(one.id, n.id, 'visual')) }))
          .filter((x) => x.nodes.length)
      : [],
  );
  function setFloor(e: Event) {
    const v = (e.target as HTMLSelectElement).value;
    store.moveToFloor([...store.selected], v);
    store.activeFloor = v;
  }

  function setGroup(e: Event) {
    const el = e.target as HTMLSelectElement;
    store.assignGroup([...store.selected], el.value || null);
    if (store.selected.length > 1) el.selectedIndex = 0; // back to "Assign to group…"
  }
</script>

<section class="panel">
  <h2>{t.space}</h2>
  {#if store.selectedLink}
    {@const l = store.selectedLink}
    <p>{t.selectedLink(store.label(l.a), store.label(l.b), l.kind)}</p>
    {#if !store.readonly}
      <button onclick={() => store.removeLink(l)}>{t.unlink}</button>
    {/if}
  {:else if one && m}
    <div class="row">
      <label for="lbl">{t.label}</label>
      <input
        id="lbl"
        value={labelDraft}
        oninput={(e) => (labelDraft = (e.target as HTMLInputElement).value)}
        onchange={commitLabel}
        onkeydown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        disabled={store.readonly}
        maxlength="12"
      />
    </div>
    {#if one.name}<p class="fullname" data-name>{one.name}</p>{/if}
    <div class="row">
      <label for="grp">{t.group}</label>
      <select id="grp" value={one.group ?? ''} onchange={setGroup} disabled={store.readonly}>
        <option value="">{t.noGroup}</option>
        {#each p.groups as g (g.id)}
          <option value={g.id}>{g.name}</option>
        {/each}
      </select>
    </div>
    {#if many}
      <div class="row">
        <label for="flr">{t.moveToFloor}</label>
        <select id="flr" value={floorOf(p, one)} onchange={setFloor} disabled={store.readonly}>
          {#each [...p.floors].reverse() as f (f.id)}<option value={f.id}>{f.name}</option>{/each}
        </select>
      </div>
      {#if !store.readonly && otherFloorSpaces.length}
        <div class="row">
          <label for="lnk">↕</label>
          <select id="lnk" onchange={(e) => linkAcross(e)}>
            <option value="" disabled selected>{t.linkOtherFloor}</option>
            {#each otherFloorSpaces as g (g.f.id)}
              <optgroup label={g.f.name}>
                {#each g.nodes as n (n.id)}<option value={n.id}>{n.label}</option>{/each}
              </optgroup>
            {/each}
          </select>
        </div>
      {/if}
      {#if !store.readonly && otherFloorVisual.length}
        <div class="row">
          <label for="vlnk">⋯</label>
          <select id="vlnk" onchange={(e) => linkAcross(e, 'visual')}>
            <option value="" disabled selected>{t.visualOtherFloor}</option>
            {#each otherFloorVisual as g (g.f.id)}
              <optgroup label={g.f.name}>
                {#each g.nodes as n (n.id)}<option value={n.id}>{n.label}</option>{/each}
              </optgroup>
            {/each}
          </select>
        </div>
      {/if}
    {/if}
    <div class="row checks">
      <label><input type="checkbox" checked={!!one.exterior} disabled={store.readonly} onchange={(e) => store.setExterior(one.id, (e.target as HTMLInputElement).checked)} /> {t.isExterior}</label>
      <label><input type="checkbox" checked={store.isOrigin(one.id)} onchange={() => store.toggleOrigin(one.id)} /> {t.isOrigin}</label>
    </div>
    <dl>
      <dt>{t.colDepth}<Help topic="depth" /></dt><dd>{fmt(m.depth)}</dd>
      <dt>{t.colTD} / {t.colMD}<Help topic="meandepth" /></dt><dd>{m.td} / {fmt(m.md)}</dd>
      <dt>{t.colRA} / {t.colRRA}</dt><dd>{fmt(m.ra)} / {fmt(m.rra)}</dd>
      <dt>{t.colInt}<Help topic="integration" /></dt><dd>{fmt(m.integration)}</dd>
      <dt>{t.colType}<Help topic="types" /></dt><dd>{m.type}</dd>
      {#if p.settings.visualLayer}
        <dt>{t.colVis}</dt><dd>{store.visibility.count.get(one.id)}</dd>
      {/if}
      <dt>{t.link}</dt><dd class="wrap">{nbrs.join(' ') || '–'}</dd>
    </dl>
    {#if !store.readonly}
      <button onclick={() => store.deleteSelection()}>{t.deleteSel}</button>
    {/if}
  {:else if store.selected.length > 1}
    <p>{t.nSelected(store.selected.length)}</p>
    {#if !store.readonly}
      <div class="btns">
        {#if store.selected.length === 2}
          <button onclick={() => store.toggleLinkSelected('access')}>{t.linkSelected}</button>
          {#if p.settings.visualLayer}
            <button onclick={() => store.toggleLinkSelected('visual')}>{t.visualSelected}</button>
          {/if}
        {/if}
        {#if many}
          <select aria-label={t.moveToFloor} onchange={setFloor}>
            <option value="" disabled selected>{t.moveToFloor}…</option>
            {#each [...p.floors].reverse() as f (f.id)}<option value={f.id}>{f.name}</option>{/each}
          </select>
        {/if}
        <select aria-label={t.assignTo} onchange={setGroup}>
          <option value="" disabled selected>{t.assignTo}</option>
          <option value="">{t.noGroup}</option>
          {#each p.groups as g (g.id)}
            <option value={g.id}>{g.name}</option>
          {/each}
        </select>
        <button onclick={() => store.deleteSelection()}>{t.deleteSel}</button>
      </div>
    {/if}
  {:else}
    <p class="muted">{t.nothingSelected}</p>
  {/if}
</section>

<style>
  .fullname {
    margin: -2px 0 6px;
    font-size: 13px;
    color: #333;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 4px 0;
  }
  .row label {
    width: 56px;
    font-size: 12px;
  }
  .row input:not([type]),
  .row select {
    flex: 1;
    min-width: 0;
  }
  .checks label {
    width: auto;
    margin-right: 10px;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 2px 10px;
    font-size: 12px;
    margin: 8px 0;
  }
  dt {
    color: #555;
  }
  dd {
    margin: 0;
    font-family: var(--mono);
  }
  .wrap {
    word-break: break-word;
  }
  .btns {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
</style>
