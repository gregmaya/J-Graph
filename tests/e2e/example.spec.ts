import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { BASE, ok } from './helpers';

test('the built-in example: scenarios, groups, comparison', async ({ browser }) => {
  const out = test.info().outputDir + '/';
  const dl = out;
  fs.mkdirSync(out, { recursive: true });
  const b = browser;
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await pg.addInitScript(() => { localStorage.setItem('jgraph.bottomOpen', '1'); localStorage.setItem('jgraph.compareBottomOpen', '1'); });
  const errs: string[] = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto(BASE + '#/app');
  await pg.locator('summary', { hasText: 'File' }).click();
  await pg.getByRole('navigation').getByRole('button', { name: 'Example: Casa Río Frío' }).click();
  await pg.waitForTimeout(400);
  ok((await pg.locator('.bar [role=tab]').allTextContents()).join('|') === 'Base|no exterior', 'two scenarios');
  ok((await pg.locator('.notes').textContent()).includes('exterior (default)'), 'Base origin is the exterior');
  ok((await pg.locator('.side').textContent()).includes('public (indoor)'), 'group name fixed');
  await pg.getByRole('button', { name: 'Compare', exact: true }).click();
  await pg.waitForTimeout(300);
  ok((await pg.locator('.cmp .hd').textContent()).includes('0 spaces added, 1 removed · 0 access links added, 4 removed'), 'compare Base vs no exterior');
  await pg.screenshot({ path: out + 'example-compare.png' });
  expect(errs).toEqual([]);
  
});
