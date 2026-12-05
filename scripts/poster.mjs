// Stills of the mini embed's first state (#/embed/mini: the J-graph from X with the plan inset),
// for a page that shows a picture and loads the live embed on click.
// Run with `npm run poster` (builds first). Writes public/embed/poster-desktop.png (1200 × 900)
// and public/embed/poster-phone.png (800 × 800), both at 2× pixel density; commit them, and
// the site serves them at /J-Graph/embed/poster-*.png.
import { preview } from 'vite';
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.join(root, 'public', 'embed');
fs.mkdirSync(outDir, { recursive: true });

const server = await preview({ root, preview: { port: 4175, strictPort: false, open: false } });
const url = server.resolvedUrls.local[0] + '#/embed/mini';
const browser = await chromium.launch();
try {
  for (const [name, w, h] of [
    ['desktop', 600, 450],
    ['phone', 400, 400],
  ]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
    await page.goto(url);
    await page.locator('g.nd').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    const file = path.join(outDir, `poster-${name}.png`);
    await page.screenshot({ path: file });
    console.log('wrote', path.relative(root, file), `${w * 2} × ${h * 2}`);
    await page.close();
  }
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}
