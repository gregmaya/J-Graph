import { mount } from 'svelte';
import './app.css';

/**
 * #/embed/mini is a separate, much smaller page (one interaction, no editing),
 * loaded on its own so it never pulls in the tool's store or the saved project.
 * Anything else under #/embed/… still opens the full embed inside App.
 */
const isMini = (h: string) => /^#\/embed\/mini(?:[/?]|$)/.test(h);
const startedMini = isMini(location.hash);
const target = document.getElementById('app')!;

if (startedMini) import('./components/MiniEmbed.svelte').then((m) => mount(m.default, { target }));
else import('./App.svelte').then((m) => mount(m.default, { target }));

// switching between the mini embed and the rest of the site in the same tab: start afresh
window.addEventListener('hashchange', () => {
  if (isMini(location.hash) !== startedMini) location.reload();
});
