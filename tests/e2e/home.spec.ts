import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { BASE, ok } from './helpers';

test('home page choices and routes', async ({ browser }) => {
  const out = test.info().outputDir + '/';
  const dl = out;
  fs.mkdirSync(out, { recursive: true });
  const b = browser;
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  const errs: string[] = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  pg.on('dialog', d => d.accept());
  await pg.goto(BASE + '');
  await pg.waitForTimeout(500);
  ok(await pg.getByRole('button', { name: /Open the example/ }).isVisible(), 'home shows example choice');
  ok(await pg.getByRole('button', { name: /Continue/ }).count() === 0, 'no "continue" when nothing is saved');
  await pg.screenshot({ path: out + 'home.png', fullPage: true });
  await pg.getByRole('button', { name: /Open the example/ }).click();
  await pg.waitForTimeout(400);
  ok(pg.url().endsWith('#/app') && (await pg.locator('.bar [role=tab]').count()) === 2, 'example opens the tool');
  await pg.locator('h1 a').click();
  await pg.waitForTimeout(300);
  ok(await pg.getByRole('button', { name: /Continue “Casa Río Frío/ }).isVisible(), 'home offers to continue');
  await pg.getByRole('button', { name: /Start a new project/ }).click();
  await pg.waitForTimeout(300);
  ok(pg.url().endsWith('#/app') && (await pg.locator('.empty').isVisible()), 'new project is empty');
  // methods back link
  await pg.goto(BASE + '#/methods');
  await pg.getByRole('link', { name: /Back to the tool/ }).click();
  await pg.waitForTimeout(200);
  ok(pg.url().endsWith('#/app'), 'methods back link goes to the tool');
  // portfolio deep link still opens the tool with the example
  await pg.goto(BASE + '#/example/casa-rio-frio');
  await pg.waitForTimeout(500);
  ok(pg.url().endsWith('#/app') && (await pg.locator('.bar [role=tab]').count()) === 2, 'example deep link');
  // open file from home
  await pg.goto(BASE + '#/');
  await pg.waitForTimeout(300);
  const [fc] = await Promise.all([pg.waitForEvent('filechooser'), pg.getByRole('button', { name: 'Open a project file…' }).click()]);
  await fc.setFiles(path.resolve('fixtures/ring.json'));
  await pg.waitForTimeout(300);
  ok(pg.url().endsWith('#/app'), 'opening a file from home goes to the tool');
  // phone
  await pg.setViewportSize({ width: 390, height: 844 });
  await pg.goto(BASE + '#/');
  await pg.waitForTimeout(400);
  ok(await pg.evaluate(() => document.documentElement.scrollWidth) <= 390, 'home fits a phone');
  await pg.screenshot({ path: out + 'home-phone.png' });
  expect(errs).toEqual([]);
  
});
