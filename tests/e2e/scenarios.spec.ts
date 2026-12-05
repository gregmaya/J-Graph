import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { BASE, csvBody, ok } from './helpers';

test('groups for several spaces, scenarios and their comparison', async ({ browser }) => {
  const out = test.info().outputDir + '/';
  const dl = out;
  fs.mkdirSync(out, { recursive: true });
  const b = browser;
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const pg = await ctx.newPage();
  await pg.addInitScript(() => { localStorage.setItem('jgraph.bottomOpen', '1'); localStorage.setItem('jgraph.compareBottomOpen', '1'); });
  const errs: string[] = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  pg.on('dialog', d => d.accept(d.type() === 'prompt' ? 'Closed garden door' : undefined));
  await pg.goto(BASE + '#/example/casa-rio-frio');
  await pg.waitForTimeout(600);
  const plan = pg.locator('svg[aria-label="Plan view"]');
  const node = async (l: string): Promise<[number, number]> => { const r = await plan.locator(`g[aria-label="${l}"] circle.node`).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };

  // box select O, P (bottom-left rooms) with shift-drag
  const [ox, oy] = await node('O'); const [px, py] = await node('P');
  await pg.keyboard.down('Shift');
  await pg.mouse.move(ox - 25, oy - 25); await pg.mouse.down(); await pg.mouse.move(px + 25, py + 25, { steps: 6 }); await pg.mouse.up();
  await pg.keyboard.up('Shift');
  ok((await pg.locator('.side').textContent()).includes('2 spaces selected'), 'shift-drag box selects 2 spaces');
  // group via groups panel
  await pg.getByRole('button', { name: '+ Add group' }).click();
  await pg.locator('.side input.name').last().fill('Bedrooms'); await pg.locator('.side input.name').last().press('Enter');
  await pg.locator('.side .g').last().locator('button.as').click();
  const grpOf = async (id) => (await pg.locator(`tbody tr[data-row="${id}"] td`).nth(1).textContent()).trim();
  ok(await grpOf('O') === 'Bedrooms' && await grpOf('P') === 'Bedrooms', 'assign selection button');
  // multi-select dropdown in inspector
  await pg.locator('tbody tr[data-row="K"]').click();
  await pg.locator('tbody tr[data-row="L"]').click({ modifiers: ['Shift'] });
  await pg.getByRole('button', { name: '+ Add group' }).click();
  await pg.getByLabel('Assign to group…').selectOption({ label: 'Group 6' });
  ok(await grpOf('K') === 'Group 6' && await grpOf('L') === 'Group 6', 'inspector dropdown assigns several');
  // select group members by count button
  await pg.getByRole('button', { name: 'Select its spaces: Bedrooms' }).click();
  ok((await pg.locator('.side').textContent()).includes('2 spaces selected'), 'select group members');
  // ctrl+A
  await pg.locator('svg[aria-label="Plan view"] rect[data-bg]').click({ position: { x: 5, y: 5 }, force: true });
  await pg.keyboard.press('Control+a');
  ok((await pg.locator('.side').textContent()).includes('21 spaces selected'), 'Ctrl+A selects all');
  await pg.keyboard.press('Escape');

  // scenarios: duplicate, then remove A–X link and add a space
  await pg.getByRole('button', { name: '+ Duplicate as new scenario' }).click();
  ok(await pg.getByRole('tab', { name: 'Option 3' }).getAttribute('aria-selected') === 'true', 'duplicate switches to Option 2');
  // select A and X then L toggles link off
  await pg.locator('tbody tr[data-row="A"]').click();
  await pg.locator('tbody tr[data-row="X"]').click({ modifiers: ['Shift'] });
  await pg.keyboard.press('l');
  // add a new space linked to B
  await pg.getByRole('button', { name: 'Add space' }).click();
  const [bx, by] = await node('B');
  await pg.mouse.click(bx + 40, by + 30);
  await pg.getByRole('button', { name: 'Access link' }).click();
  const [nx, ny] = await node('A1');
  await pg.mouse.move(nx, ny); await pg.mouse.down(); await pg.mouse.move(bx, by, { steps: 5 }); await pg.mouse.up();
  await pg.getByRole('button', { name: 'Select', exact: true }).click();
  ok(await pg.locator('tbody tr[data-row]').count() === 22, 'Option 2 has 22 spaces');
  // rename via prompt
  await pg.getByRole('button', { name: 'Rename scenario' }).click();
  ok(await pg.getByRole('tab', { name: 'Closed garden door' }).count() === 1, 'rename');
  // base unchanged
  await pg.getByRole('tab', { name: 'Base' }).click();
  ok(await pg.locator('tbody tr[data-row]').count() === 21, 'Base still 21 spaces');
  ok((await pg.locator('.side').textContent()).includes('26'), 'Base still 26 links');
  // undo the switch goes back to option
  await pg.keyboard.press('Control+z');
  ok(await pg.locator('tbody tr[data-row]').count() === 22, 'undo restores previous scenario');
  await pg.getByRole('tab', { name: 'Base' }).click();

  // compare
  await pg.getByRole('button', { name: 'Compare', exact: true }).click();
  await pg.locator('.cmp .hd select').nth(1).selectOption({ label: 'Closed garden door' });
  await pg.waitForTimeout(300);
  const head = await pg.locator('.cmp .hd').textContent();
  ok(head.includes('1 space added, 0 removed · 1 access link added, 1 removed'), 'change summary: ' + head.match(/\d+ spaces.*removed/)?.[0]);
  const rowA = await pg.locator('.cmp tbody tr[data-row="A"] td').allTextContents();
  ok(rowA[1] === 'links changed', 'A marked links changed');
  const rowNew = await pg.locator('.cmp tbody tr[data-row="n1"] td').allTextContents();
  ok(rowNew[1] === 'new', 'new space row');
  ok(await pg.locator('svg[aria-label^="J-graph A"]').count() === 1 && await pg.locator('svg[aria-label^="J-graph B"]').count() === 1, 'two J-graphs');
  const sum = await pg.locator('.cmp .side').textContent();
  ok(sum.includes('Share of C spaces') && sum.includes('†'), 'normalised summary with size note');
  // click row highlights in both J-graphs
  await pg.locator('.cmp tbody tr[data-row="A"]').click();
  ok(await pg.locator('svg[aria-label^="J-graph"] g[aria-label="A"] circle[data-ui]').count() === 2, 'row click highlights both J-graphs');
  await pg.screenshot({ path: out + '09-compare.png' });
  await pg.locator('.cmp summary:has-text("Export")').click();
  const [d] = await Promise.all([pg.waitForEvent('download'), pg.getByRole('button', { name: 'Changes per space (CSV)' }).click()]);
  const csv = csvBody(fs.readFileSync(await d.path(), 'utf8'));
  ok(csv.startsWith('space,change,exterior,type_a') && csv.split('\r\n').length === 24, 'comparison CSV');

  // save and reopen keeps scenarios
  await pg.getByRole('button', { name: 'Back to editing' }).click();
  await pg.locator('summary', { hasText: 'File' }).click();
  const [sv] = await Promise.all([pg.waitForEvent('download'), pg.getByRole('button', { name: 'Save project (.jgraph.json)' }).click()]);
  const saved = out + 'scen.jgraph.json'; await sv.saveAs(saved);
  const pj = JSON.parse(fs.readFileSync(saved, 'utf8'));
  ok(pj.scenarios.length === 3 && pj.scenarios[2].nodes.length === 22 && pj.nodes.length === 21, 'saved file has both scenarios');
  await pg.reload(); await pg.waitForTimeout(600);
  ok(await pg.locator('.bar [role=tab]').count() === 3, 'autosave keeps scenarios');
  expect(errs).toEqual([]);
  
});
