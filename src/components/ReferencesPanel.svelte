<script lang="ts">
  import { references } from '../lib/references';
  import { t } from '../lib/strings';
  let { onclose }: { onclose: () => void } = $props();
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />
<aside class="drawer" aria-label={t.references}>
  <div class="hd">
    <h2>{t.references}</h2>
    <button onclick={onclose} aria-label={t.close}>×</button>
  </div>
  <ul>
    {#each references as r (r.key)}
      <li>
        <p>{r.text}</p>
        <p class="muted small">{r.note}</p>
      </li>
    {/each}
  </ul>
  <p class="small"><a href="#/methods" onclick={onclose}>{t.methods} →</a></p>
</aside>

<style>
  .drawer {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    width: min(380px, 100vw);
    background: #fff;
    border-left: 1px solid #111;
    z-index: 40;
    padding: 12px 16px;
    overflow: auto;
    font-size: 13px;
  }
  .hd {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .hd button {
    border: 0;
    background: none;
    font-size: 20px;
    cursor: pointer;
  }
  ul {
    padding-left: 16px;
  }
  li p {
    margin: 2px 0;
  }
  li {
    margin-bottom: 10px;
  }
</style>
