import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { BASE, ok } from './helpers';

test('linking across floors and visual links between floors', async ({ browser }) => {
  const out = test.info().outputDir + '/';
  const dl = out;
  fs.mkdirSync(out, { recursive: true });
  const b = browser;
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  const errs: string[] = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  pg.on('dialog', d => d.accept());
  await pg.goto(BASE + '#/example/casa-rio-frio');
  await pg.waitForTimeout(600);
  const plan = pg.locator('svg[aria-label="Plan view"]');
  const tabs = pg.locator('.floors [role=tab]');
  const node = async (l: string): Promise<[number, number]> => { const r = await plan.locator(`g[aria-label="${l}"] circle.node`).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const links = async () => (await plan.locator('g.vert text').allTextContents());
  // floor order menu
  await pg.locator('.floors summary').click();
  ok(await pg.getByRole('button', { name: /Move this floor up the building/ }).isVisible(), 'floor menu has clearly named reorder');
  await pg.getByRole('button', { name: /Move this floor up the building/ }).click();
  ok((await tabs.allTextContents()).join('|') === 'Main level|Upper level', 'reorder moves the tab');
  await pg.keyboard.press('Control+z');
  ok((await tabs.allTextContents()).join('|') === 'Upper level|Main level', 'undo reorder');
  await pg.locator('.floors summary').click(); // close
  // click-to-link across floors: A (main) -> T (upper)
  await pg.getByRole('button', { name: 'Access link', exact: true }).click();
  await pg.mouse.click(...(await node('A')));
  ok((await pg.locator('.pending').textContent()).includes('Access link from A (Main level)'), 'banner after first click');
  ok(await pg.locator('.floors .tab.waiting').count() === 1, 'other floor tab highlighted');
  await pg.screenshot({ path: out + '13-pending.png' });
  await tabs.filter({ hasText: 'Upper level' }).click();
  ok(await pg.locator('.pending').isVisible(), 'pending survives the floor switch');
  await pg.mouse.click(...(await node('T')));
  ok(await pg.locator('.pending').count() === 0, 'second click finishes');
  ok((await links()).some(s => s.includes('Main level · A')), 'T now has a stair stub to A');
  await pg.screenshot({ path: out + '14-linked.png' });
  // stub label jumps to the other floor and selects the space
  await plan.locator('g.vert text', { hasText: 'Main level · A' }).click();
  ok((await pg.locator('.floors [role=tab][aria-selected=true]').textContent()) === 'Main level', 'stub label goes to the other floor');
  ok((await pg.locator('#lbl').inputValue()) === 'A', 'and selects the space');
  // Esc cancels a pending link
  await pg.getByRole('button', { name: 'Access link', exact: true }).click();
  await pg.mouse.click(...(await node('B')));
  await pg.keyboard.press('Escape');
  ok(await pg.locator('.pending').count() === 0, 'Esc cancels');
  // linking in the J-graph: E -> S (different floors)
  const j = pg.locator('svg[aria-label="Justified graph"]');
  const jn = async (l: string): Promise<[number, number]> => { const r = await j.locator(`g[aria-label="${l}"] circle.node`).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  await pg.mouse.click(...(await jn('E')));
  await pg.mouse.click(...(await jn('S')));
  ok((await links()).some(s => s.includes('Upper level · S')), 'link made in the J-graph across floors');
  // same-floor click-to-link still works and clicking an existing pair removes it
  await pg.mouse.click(...(await node('E')));
  await pg.mouse.click(...(await node('K')));
  const n1 = await plan.locator('line.acc').count();
  await pg.mouse.click(...(await node('E')));
  await pg.mouse.click(...(await node('K')));
  ok(await plan.locator('line.acc').count() === n1 - 1, 'clicking a linked pair again unlinks');
  // visual links across floors: stubs dotted
  await pg.getByRole('button', { name: 'Select', exact: true }).click();
  await pg.getByRole('checkbox', { name: 'Show visual links layer' }).check();
  await pg.getByRole('button', { name: 'Visual link', exact: true }).click();
  await pg.mouse.click(...(await node('C')));
  await tabs.filter({ hasText: 'Upper level' }).click();
  await pg.mouse.click(...(await node('R')));
  ok((await links()).some(s => s.startsWith('⋯') && s.includes('Main level · C')), 'visual link across floors shown as dotted stub');
  await pg.screenshot({ path: out + '15-visual.png' });
  // inspector visual menu
  await pg.getByRole('button', { name: 'Select', exact: true }).click();
  await pg.mouse.click(...(await node('S')));
  ok(await pg.locator('#vlnk').count() === 1 && await pg.locator('#lnk').count() === 1, 'inspector offers stair and visual link to other floors');
  expect(errs).toEqual([]);
  
});
