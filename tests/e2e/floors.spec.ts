import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { BASE, ok } from './helpers';

test('floors, crop, stairs, per-floor summaries', async ({ browser }) => {
  const out = test.info().outputDir + '/';
  const dl = out;
  fs.mkdirSync(out, { recursive: true });
  const b = browser;
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  await pg.addInitScript(() => { localStorage.setItem('jgraph.bottomOpen', '1'); });
  const errs: string[] = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  pg.on('dialog', d => d.accept(d.type() === 'prompt' ? 'Roof' : undefined));
  await pg.goto(BASE + '#/example/casa-rio-frio');
  await pg.waitForTimeout(600);
  const plan = pg.locator('svg[aria-label="Plan view"]');
  const tabs = pg.locator('.floors [role=tab]');
  ok((await tabs.allTextContents()).join('|') === 'Upper level|Main level', 'floor tabs, top floor first');
  const shown = async () => (await plan.locator('g.nd').evaluateAll(gs => gs.map(g => g.getAttribute('aria-label')))).sort().join('');
  ok(!(await shown()).includes('R') && (await shown()).includes('B'), 'main level hides R, S, T');
  const stubs = await plan.locator('g.vert text').allTextContents();
  ok(stubs.length === 2 && stubs.every(s => s.includes('Upper level · R')), 'stair stubs from B and D: ' + stubs.join(' / '));
  await pg.screenshot({ path: out + '10-main.png' });
  await tabs.filter({ hasText: 'Upper level' }).click();
  ok((await shown()) === 'RST', 'upper level shows R, S, T');
  ok((await plan.locator('g.vert text').allTextContents()).length === 2, 'R has two stubs down');
  await pg.screenshot({ path: out + '11-upper.png' });
  // numbers unchanged by floors
  ok((await pg.locator('.side').textContent()).includes('3.085'), 'mean MD unchanged (3.085)');
  // crop: drag the se handle in, Done, then undo
  const before = await plan.locator('clipPath rect').first().getAttribute('width');
  await pg.getByRole('button', { name: 'Crop', exact: true }).click();
  await pg.waitForTimeout(200);
  const h = await plan.locator('[data-handle=se]').boundingBox();
  await pg.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await pg.mouse.down();
  await pg.mouse.move(h.x - 60, h.y - 40, { steps: 5 }); await pg.mouse.up();
  await pg.getByRole('button', { name: 'Done' }).click();
  await pg.waitForTimeout(200);
  const after = await plan.locator('clipPath rect').first().getAttribute('width');
  ok(+after < +before, `crop narrower (${before} → ${after})`);
  await pg.keyboard.press('Control+z');
  await pg.waitForTimeout(200);
  ok(await plan.locator('clipPath rect').first().getAttribute('width') === before, 'undo restores the crop');
  // add a floor, add a space on it, link it to R via the inspector
  await pg.getByRole('button', { name: '+ Add floor' }).click();
  ok((await tabs.allTextContents())[0] === 'Floor 3', 'new floor on top');
  await pg.locator('.floors summary').click(); await pg.getByRole('button', { name: 'Rename…' }).click();
  ok((await tabs.allTextContents())[0] === 'Roof', 'renamed');
  await pg.getByRole('button', { name: 'Add space' }).click();
  const bb = await plan.boundingBox();
  await pg.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height * 0.5);
  await pg.getByRole('button', { name: 'Select', exact: true }).click();
  await pg.locator('#lnk').selectOption({ label: 'R' });
  ok((await plan.locator('g.vert text').allTextContents()).some(s => s.includes('Upper level · R')), 'link across floors from the inspector');
  ok(await pg.locator('tbody tr[data-row]').count() === 22, 'space added (22)');
  // colour by floor
  await pg.locator('.j-pane select').selectOption('floor');
  ok((await pg.locator('.notes .legend').textContent()).includes('Roof'), 'floor legend');
  ok((await pg.locator('.side').textContent()).includes('Upper level'), 'per-floor summary column');
  // delete floor removes its space
  await pg.locator('.floors summary').click(); await pg.getByRole('button', { name: 'Delete floor…' }).click();
  ok(await pg.locator('tbody tr[data-row]').count() === 21 && (await tabs.count()) === 2, 'delete floor removes it and its spaces');
  // compare plan has floor tabs
  await pg.addInitScript(() => localStorage.setItem('jgraph.compareBottomOpen', '1'));
  await pg.getByRole('button', { name: 'Compare', exact: true }).click();
  await pg.locator('.cmp .drawer').click();
  await pg.waitForTimeout(200);
  ok(await pg.locator('.cmp .ftabs button').count() === 2, 'comparison plan has floor tabs');
  await pg.locator('.cmp .ftabs button', { hasText: 'Main level' }).click();
  ok(await pg.locator('svg[aria-label="Plan: changes between scenarios"] g.nd[aria-label="X"]').count() === 1, 'comparison shows the main level with X');
  await pg.screenshot({ path: out + '12-compare-floor.png' });
  expect(errs).toEqual([]);
  
});
