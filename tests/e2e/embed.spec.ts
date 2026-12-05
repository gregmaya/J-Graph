import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { BASE, ok } from './helpers';

test('embed mode in an iframe, and the saved project is left alone', async ({ browser }) => {
  const out = test.info().outputDir + '/';
  const dl = out;
  fs.mkdirSync(out, { recursive: true });
  // a stand-in for the portfolio page that embeds the tool
  fs.writeFileSync(
    out + 'host.html',
    `<!doctype html><html><body style="margin:0"><p>Portfolio column</p><iframe src="${BASE}#/embed" title="J-Graph" style="width:820px;height:560px;border:1px solid #ccc"></iframe></body></html>`,
  );
  const b = browser;
  const ctx = await b.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  const errs: string[] = []; pg.on('pageerror', e => errs.push(String(e)));
  // 1. a visitor has their own saved project in the full tool
  await pg.goto(BASE + '#/app');
  await pg.waitForTimeout(400);
  await pg.locator('input.pname').fill('My own house'); await pg.locator('input.pname').press('Enter');
  await pg.getByRole('button', { name: 'Add space' }).click();
  const bb = await pg.locator('svg[aria-label="Plan view"]').boundingBox();
  await pg.mouse.click(bb.x + 100, bb.y + 100);
  await pg.waitForTimeout(800);
  // 2. the portfolio page with the embed
  await pg.goto('file://' + out + 'host.html');
  const fr = pg.frameLocator('iframe');
  await fr.locator('svg[aria-label="Justified graph"]').waitFor();
  await pg.waitForTimeout(700);
  ok(await fr.locator('.etop').count() === 1 && (await fr.locator('.ename').textContent()).includes('Casa Río Frío'), 'embed shows the example with a compact header');
  ok(await fr.locator('.toolbar').count() === 0 && await fr.locator('header summary').count() === 0, 'no editing toolbar or menus');
  ok(await fr.locator('svg[aria-label="Plan view"]').isVisible() && await fr.locator('svg[aria-label="Justified graph"]').isVisible(), 'plan and J-graph side by side');
  ok(await fr.locator('.floors [role=tab]').count() === 2, 'floor tabs');
  ok(await fr.locator('.bar [role=tab]').count() === 2, 'scenario tabs');
  ok(await fr.getByRole('link', { name: /Open in J-Graph/ }).getAttribute('target') === '_blank', 'link to the full tool opens a new tab');
  // explore: select a space -> card
  const j = fr.locator('svg[aria-label="Justified graph"]');
  await j.locator('g[aria-label="C"] circle.node').click();
  ok(await fr.locator('.card').isVisible() && (await fr.locator('.card').textContent()).includes('2.086'), 'card with the selected space\'s measures');
  await pg.screenshot({ path: out + '16-embed.png' });
  // pick origins
  await fr.locator('.card .x').click();
  await fr.getByRole('button', { name: 'Pick origins' }).click();
  await j.locator('g[aria-label="C"] circle.node').click();
  ok((await fr.locator('.notes').textContent()).includes('Origin: C'), 'origin can be changed');
  await fr.getByRole('button', { name: 'Pick origins' }).click();
  // compare
  await fr.getByRole('button', { name: 'Compare', exact: true }).click();
  await pg.waitForTimeout(300);
  ok(await fr.locator('svg[aria-label^="J-graph B"]').isVisible(), 'comparison works in the embed');
  await pg.screenshot({ path: out + '17-embed-compare.png' });
  // no editing: add-space mode not reachable, keyboard shortcuts off
  await fr.getByRole('button', { name: 'Back to editing' }).click();
  await j.click({ position: { x: 5, y: 5 } });
  await pg.keyboard.press('a');
  ok(await fr.locator('.toolbar').count() === 0, 'shortcuts do not enable editing');
  // 3. the visitor's saved project is untouched
  await pg.waitForTimeout(800);
  await pg.goto(BASE + '');
  await pg.waitForTimeout(500);
  ok(await pg.getByRole('button', { name: /Continue “My own house”/ }).isVisible(), 'saved project untouched by the embed');
  // 4. narrow embed (phone column)
  await pg.setViewportSize({ width: 400, height: 700 });
  await pg.goto('file://' + out + 'host.html');
  await pg.evaluate(() => { const f = document.querySelector('iframe'); f.style.width = '360px'; });
  await pg.waitForTimeout(800);
  ok(await fr.locator('.tabs button').first().isVisible(), 'narrow embed switches to tabs');
  expect(errs).toEqual([]);
  
});
