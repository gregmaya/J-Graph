<script lang="ts">
  import { analyse, jLayout, parseProject } from '../lib/graph';
  import { jGeometry, arc } from '../lib/jgraphGeometry';
  import { references } from '../lib/references';
  import { t } from '../lib/strings';
  import { onMount } from 'svelte';
  import { fetchManifest, samplesBase, type SampleRecord } from '../lib/samples';
  import example from '../../examples/casa-rio-frio.jgraph.json';

  let {
    saved,
    onexample,
    onnew,
    onopen,
    oncontinue,
    onsamples,
    onsample,
  }: {
    saved: { name: string; spaces: number } | null;
    onexample: () => void;
    onnew: () => void;
    onopen: () => void;
    oncontinue: () => void;
    onsamples: () => void;
    onsample: (id: string) => void;
  } = $props();

  // one featured sample per category, in the library's order
  let picks = $state<{ s: SampleRecord; color: string; cat: string }[]>([]);
  onMount(async () => {
    try {
      const m = await fetchManifest();
      picks = m.categories.flatMap((c) => {
        const s = m.samples.find((x) => x.id === c.featured);
        return s ? [{ s, color: c.color ?? '#777', cat: c.title }] : [];
      });
    } catch {
      picks = [];
    }
  });

  const REPO = 'https://github.com/gregmaya/J-Graph';
  const COLAB = 'https://colab.research.google.com/github/gregmaya/J-Graph/blob/main/notebooks/jgraph_walkthrough.ipynb';
  const PORTFOLIO = 'https://gregmaya.github.io/portfolio/';

  // a small drawing of the example's J-graph, from the exterior
  const ex = parseProject(JSON.stringify(example));
  const an = analyse(ex);
  const geo = jGeometry(jLayout(an.adj, new Map([...an.nodes].map(([id, m]) => [id, m.depth]))));
  const access = ex.links.filter((l) => l.kind === 'access');
</script>

<div class="home">
  <header>
    <h1>{t.appTitle}</h1>
    <nav>
      <a href="#/methods">{t.methods}</a>
      <a href="#references">{t.references}</a>
      <a href={REPO}>GitHub</a>
    </nav>
  </header>

  <section class="hero">
    <div class="intro">
      <p class="lead">{t.homeLead}</p>
      <p class="muted">{t.homePrivacy}</p>
      <div class="choices">
        {#if saved}
          <button class="choice primary" onclick={oncontinue}>
            <span class="c-title">{t.continueSaved(saved.name)}</span>
            <span class="c-note">{t.continueNote(saved.spaces)}</span>
          </button>
        {/if}
        <button class="choice" class:primary={!saved} onclick={onexample}>
          <span class="c-title">{t.startExample}</span>
          <span class="c-note">{t.startExampleNote}</span>
        </button>
        <button class="choice" onclick={onnew}>
          <span class="c-title">{t.startNew}</span>
          <span class="c-note">{t.startNewNote}</span>
        </button>
        <button class="choice" onclick={onsamples}>
          <span class="c-title">{t.startSample}</span>
          <span class="c-note">{t.startSampleNote}</span>
        </button>
        <button class="link" onclick={onopen}>{t.openFile}</button>
      </div>
    </div>
    <svg class="art" viewBox={`-30 -30 ${geo.width + 60} ${geo.height + 60}`} aria-hidden="true">
      {#each access as l (l.a + l.b)}
        {@const p = geo.pos.get(l.a)!}
        {@const q = geo.pos.get(l.b)!}
        {#if p.row === q.row}
          <path d={arc(p, q)} fill="none" stroke="#111" stroke-width="1" />
        {:else}
          <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#111" stroke-width="1" />
        {/if}
      {/each}
      {#each ex.nodes as n (n.id)}
        {@const p = geo.pos.get(n.id)!}
        <circle cx={p.x} cy={p.y} r="9" fill={n.exterior ? '#111' : '#fff'} stroke={n.exterior ? '#e07a1f' : '#111'} stroke-width={n.exterior ? 3 : 1} />
        <text x={p.x} y={p.y} text-anchor="middle" dominant-baseline="central" font-size="8" fill={n.exterior ? '#fff' : '#111'}>{n.label}</text>
      {/each}
    </svg>
  </section>

  {#if picks.length}
    <section class="examples" aria-label={t.learnByExample}>
      <div class="ex-hd">
        <h2>{t.learnByExample}</h2>
        <span class="muted">{t.learnByExampleNote}</span>
        <button class="link" onclick={onsamples}>{t.browseAll}</button>
      </div>
      <div class="ex-row">
        {#each picks as { s, color, cat } (s.id)}
          <button class="ex" style:--c={color} data-pick={s.id} onclick={() => onsample(s.id)}>
            <span class="ex-cat">{cat}</span>
            <img src={samplesBase() + s.thumbnail} alt="" />
            <span class="ex-title">{s.title}</span>
            <span class="ex-meta">{t.sampleStats(s.stats.spaces, s.stats.links, s.stats.floors)}</span>
          </button>
        {/each}
      </div>
    </section>
  {/if}

  <div class="cols">
    <section>
      <h2>{t.whatTitle}</h2>
      <ul>
        {#each t.what as w (w)}<li>{w}</li>{/each}
      </ul>
      <p><a href="#/methods">{t.readMethods} →</a> · <a href={COLAB}>{t.notebook}</a></p>
    </section>
    <section>
      <h2>{t.contextTitle}</h2>
      {#each t.context as c (c)}<p>{c}</p>{/each}
    </section>
  </div>

  <div class="cols">
    <section id="references">
      <h2>{t.referencesTitle}</h2>
      <ul class="refs">
        {#each references as r (r.key)}
          <li>{r.text} <span class="muted">— {r.note}</span></li>
        {/each}
      </ul>
    </section>
    <section>
      <h2>{t.creditsTitle}</h2>
      <dl>
        {#each t.credits as [k, v] (k)}
          <dt>{k}</dt>
          <dd>{v}</dd>
        {/each}
      </dl>
      <p><a href={PORTFOLIO}>{t.portfolio}</a> · <a href={REPO}>{t.sourceCode}</a></p>
    </section>
  </div>
</div>

<style>
  .home {
    max-width: 1080px;
    margin: 0 auto;
    padding: 18px 24px 80px;
    line-height: 1.55;
    font-size: 15px;
  }
  header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    border-bottom: 1px solid #111;
    padding-bottom: 8px;
  }
  h1 {
    margin: 0;
    font: 22px var(--mono);
    color: var(--accent);
  }
  header nav {
    display: flex;
    gap: 16px;
    font-size: 14px;
  }
  .hero {
    display: grid;
    grid-template-columns: 1.1fr 1fr;
    gap: 32px;
    align-items: center;
    padding: 36px 0 28px;
    border-bottom: 1px solid #ddd;
  }
  .lead {
    font-size: 22px;
    line-height: 1.35;
    margin: 0 0 10px;
  }
  .choices {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 24px;
    max-width: 440px;
  }
  .examples {
    padding: 20px 0 24px;
    border-bottom: 1px solid #ddd;
  }
  .ex-hd {
    display: flex;
    align-items: baseline;
    gap: 14px;
    flex-wrap: wrap;
  }
  .ex-hd h2 {
    margin: 0;
  }
  .ex-hd .link {
    margin-left: auto;
  }
  .ex-row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
    gap: 14px;
    margin-top: 12px;
  }
  .ex {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    text-align: left;
    gap: 3px;
    padding: 8px;
    border-top: 3px solid var(--c);
  }
  .ex img {
    width: 100%;
    aspect-ratio: 4 / 3;
    object-fit: contain;
    background: #fafafa;
  }
  .ex-cat {
    font: 11px var(--mono);
    color: var(--c);
  }
  .ex-title {
    font-size: 13.5px;
  }
  .ex-meta {
    font: 11.5px var(--mono);
    opacity: 0.7;
  }
  @media (max-width: 700px) {
    .ex-row {
      grid-template-columns: 1fr;
    }
  }
  .choice {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    text-align: left;
    padding: 10px 14px;
    gap: 2px;
  }
  .choice.primary {
    background: #111;
    color: #fff;
  }
  .choice.primary:hover {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .c-title {
    font: 15px var(--mono);
  }
  .c-note {
    font-size: 12.5px;
    opacity: 0.75;
  }
  .link {
    align-self: flex-start;
    border: 0;
    background: none;
    padding: 2px 0;
    text-decoration: underline;
    font-size: 14px;
  }
  .art {
    width: 100%;
    max-height: 440px;
    font-family: var(--mono);
  }
  .cols {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 40px;
    padding: 8px 0 16px;
  }
  h2 {
    font-size: 15px;
    margin-top: 22px;
  }
  ul {
    padding-left: 18px;
  }
  li {
    margin-bottom: 6px;
  }
  .refs {
    font-size: 14px;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 6px 14px;
    font-size: 14px;
  }
  dt {
    color: #555;
  }
  dd {
    margin: 0;
  }
  @media (max-width: 760px) {
    .hero,
    .cols {
      grid-template-columns: 1fr;
      gap: 16px;
    }
    .hero {
      padding-top: 20px;
    }
    .art {
      max-height: 300px;
      order: -1;
    }
    .lead {
      font-size: 19px;
    }
    header nav {
      gap: 10px;
    }
  }
</style>
