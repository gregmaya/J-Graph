import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { BASE, ok } from './helpers';

test('colour options, comparison colouring, phone layout', async ({ browser }) => {
  const out = test.info().outputDir + '/';
  const dl = out;
  fs.mkdirSync(out, { recursive: true });
  const b = browser;
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await pg.addInitScript(() => { localStorage.setItem('jgraph.bottomOpen', '1'); localStorage.setItem('jgraph.compareBottomOpen', '1'); });
  const errs: string[] = []; pg.on('pageerror', e => errs.push(String(e)));
  pg.on('dialog', d => d.accept(d.type() === 'prompt' ? 'Closed garden door' : undefined));
  await pg.goto(BASE + '#/example/casa-rio-frio');
  await pg.waitForTimeout(500);
  // main colour: none
  await pg.locator('.j-pane select').selectOption('none');
  const fills = await pg.$$eval('svg[aria-label="Justified graph"] g[data-id] circle.node', cs => [...new Set(cs.map(c => c.getAttribute('fill')))]);
  ok(fills.sort().join() === '#111111,#ffffff', 'Colour by None: white nodes, black exterior ' + fills);
  ok(await pg.locator('.notes .legend').count() === 0, 'no legend for None');
  await pg.locator('.j-pane select').selectOption('integration');
  // scenario with A–X closed
  await pg.getByRole('button', { name: '+ Duplicate as new scenario' }).click();
  await pg.locator('tbody tr[data-row="A"]').click();
  await pg.locator('tbody tr[data-row="X"]').click({ modifiers: ['Shift'] });
  await pg.keyboard.press('l');
  await pg.getByRole('button', { name: 'Rename scenario' }).click();
  await pg.getByRole('button', { name: 'Compare', exact: true }).click();
  await pg.waitForTimeout(300);
  const sel = pg.locator('.cmp .legend select');
  ok(await sel.inputValue() === 'integration', 'comparison colour follows project setting');
  // shared scale: same integration -> same colour. C is 2.086 (A) and ~2.14 (B): check legend range spans both
  const legend = await pg.locator('.cmp .legend').textContent();
  ok(/0\.\d\d.*2\.\d\d/.test(legend), 'shared integration legend ' + legend.replace(/\s+/g, ' '));
  for (const m of ['group', 'depth', 'change', 'none']) {
    await sel.selectOption(m);
    const f = await pg.$$eval('svg[aria-label^="J-graph B"] g[data-id] circle.node', cs => new Set(cs.map(c => c.getAttribute('fill'))).size);
    ok(m === 'none' ? f <= 2 : f > 3, `compare colour ${m}: ${f} distinct fills`);
  }
  await sel.selectOption('change');
  await pg.locator('.cmp tbody tr[data-row="A"]').click();
  await pg.screenshot({ path: out + 'compare.png' });
  // phone compare
  await pg.waitForTimeout(700); const ph = pg; await ph.getByRole('button', { name: 'Back to editing' }).click(); await ph.setViewportSize({ width: 390, height: 844 });
  await ph.goto(BASE + '#/app');
  await ph.waitForTimeout(500);
  ok(await ph.locator('.bar [role=tab]').count() === 3, 'phone sees scenarios');
  await ph.getByRole('button', { name: 'Compare', exact: true }).click();
  await ph.getByRole('button', { name: 'J-graph', exact: true }).click();
  ok(await ph.locator('svg[aria-label^="J-graph A"]').isVisible() && await ph.locator('svg[aria-label^="J-graph B"]').isVisible(), 'phone shows both J-graphs');
  ok(await ph.evaluate(() => document.documentElement.scrollWidth) <= 390, 'no horizontal scroll on phone');
  await ph.screenshot({ path: out + 'phone-compare.png' });
  expect(errs).toEqual([]);
  
});
