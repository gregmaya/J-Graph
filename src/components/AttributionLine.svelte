<script lang="ts">
  import { store } from '../lib/state.svelte';
  import { t } from '../lib/strings';
  const a = $derived(store.project.attribution);
</script>

{#if a}
  <p class="attr" title={a.licence ?? ''}>
    {t.planCredit}: {a.text}
    {#if a.source?.url}<a href={a.source.url} target="_blank" rel="noopener">{t.sourceLink} ↗</a>{/if}
  </p>
{/if}

<style>
  .attr {
    margin: 0;
    padding: 3px 10px;
    font-size: 11px;
    color: #666;
    border-top: 1px solid #eee;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
