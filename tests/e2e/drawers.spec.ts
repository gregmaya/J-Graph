import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { BASE, ok } from './helpers';

test('bottom panels collapse and remember their state', async ({ browser }) => {
  const out = test.info().outputDir + '/';
  const dl = out;
  fs.mkdirSync(out, { recursive: true });
  const b = browser;
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  const errs: string[] = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto(BASE + '#/example/casa-rio-frio');
  await pg.waitForTimeout(500);
  const drawer = pg.locator('.table-pane .drawer');
  ok(await drawer.getAttribute('aria-expanded') === 'false', 'measures collapsed by default');
  ok(await pg.locator('#measures-table').count() === 0, 'no table rendered when collapsed');
  const jh1 = (await pg.locator('.j-pane').boundingBox()).height;
  await pg.screenshot({ path: out + 'collapsed.png' });
  await drawer.click();
  ok(await pg.locator('tbody tr[data-row]').count() === 21, 'opens to show the table');
  const jh2 = (await pg.locator('.j-pane').boundingBox()).height;
  ok(jh1 > jh2 + 150, `J-graph gets the room when collapsed (${Math.round(jh1)} vs ${Math.round(jh2)})`);
  await pg.reload(); await pg.waitForTimeout(500);
  ok(await pg.locator('.table-pane .drawer').getAttribute('aria-expanded') === 'true', 'open state remembered');
  await pg.locator('.table-pane .drawer').click();
  // compare
  await pg.getByRole('button', { name: 'Compare', exact: true }).click();
  await pg.waitForTimeout(300);
  ok(await pg.locator('.cmp .table').isHidden() && await pg.locator('.cmp .plan').isHidden(), 'comparison bottom collapsed by default');
  await pg.screenshot({ path: out + 'compare-collapsed.png' });
  await pg.locator('.cmp .drawer').click();
  ok(await pg.locator('.cmp tbody tr[data-row]').count() > 10 && await pg.locator('svg[aria-label="Plan: changes between scenarios"]').isVisible(), 'comparison bottom opens');
  // phone: table tab still shows table even when collapsed
  await pg.locator('.cmp .drawer').click();
  await pg.getByRole('button', { name: 'Back to editing' }).click();
  await pg.setViewportSize({ width: 390, height: 844 });
  await pg.getByRole('button', { name: 'Table', exact: true }).click();
  ok(await pg.locator('tbody tr[data-row]').count() === 21, 'phone Table tab shows table regardless');
  await pg.getByRole('button', { name: 'Compare', exact: true }).click();
  await pg.getByRole('button', { name: 'Table', exact: true }).click();
  ok(await pg.locator('.cmp tbody tr[data-row]').first().isVisible(), 'phone comparison table tab works');
  await pg.getByRole('button', { name: 'Plan', exact: true }).click();
  ok(await pg.locator('svg[aria-label="Plan: changes between scenarios"]').isVisible(), 'phone comparison plan tab works');
  expect(errs).toEqual([]);
  
});
