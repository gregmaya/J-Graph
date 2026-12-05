import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { BASE, ok } from './helpers';

test('builds a graph by hand: spaces, links, exterior, undo/redo, origins, groups, visual links, exports, save and reopen', async ({ browser }) => {
  const out = test.info().outputDir + '/';
  const dl = out;
  fs.mkdirSync(out, { recursive: true });
  const b = browser;
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const pg = await ctx.newPage();
  await pg.addInitScript(() => { localStorage.setItem('jgraph.bottomOpen', '1'); localStorage.setItem('jgraph.compareBottomOpen', '1'); });
  const errs: string[] = [];
  pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  pg.on('pageerror', e => errs.push(String(e)));
  pg.on('dialog', d => d.accept());
  await pg.goto(BASE + '#/app');
  await pg.waitForTimeout(300);

  // load plan
  const [fc] = await Promise.all([pg.waitForEvent('filechooser'), pg.getByRole('button', { name: 'Load plan image…' }).first().click()]);
  await fc.setFiles(path.resolve('tests/e2e/assets/plan.png'));
  await pg.waitForTimeout(300);
  ok(await pg.locator('svg[aria-label="Plan view"] image').count() === 1, 'plan image shown');

  // add 4 spaces
  await pg.getByRole('button', { name: 'Add space' }).click();
  const plan = pg.locator('svg[aria-label="Plan view"]');
  const bb = await plan.boundingBox();
  const pts = [[0.2, 0.8], [0.4, 0.6], [0.6, 0.6], [0.5, 0.3]];
  for (const [x, y] of pts) await pg.mouse.click(bb.x + bb.width * x, bb.y + bb.height * y);
  ok(await pg.locator('tbody tr[data-row]').count() === 4, '4 spaces added');
  const labels = await pg.$$eval('tbody tr[data-row] td:first-child', t => t.map(x => x.textContent.trim()));
  ok(labels.join() === 'A1,A2,A3,A4', 'auto labels ' + labels);

  // drag links in link mode
  await pg.getByRole('button', { name: 'Access link' }).click();
  const node = async (label: string): Promise<[number, number]> => { const c = pg.locator(`svg[aria-label="Plan view"] g[aria-label="${label}"] circle.node`); const r = await c.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const link = async (a: string, b2: string) => { const [x1, y1] = await node(a); const [x2, y2] = await node(b2); await pg.mouse.move(x1, y1); await pg.mouse.down(); await pg.mouse.move((x1 + x2) / 2, (y1 + y2) / 2, { steps: 4 }); await pg.mouse.move(x2, y2, { steps: 4 }); await pg.mouse.up(); };
  await link('A1', 'A2'); await link('A2', 'A3'); await link('A3', 'A4'); await link('A4', 'A2');
  await link('A2', 'A1'); // duplicate ignored
  ok(await pg.locator('svg[aria-label="Plan view"] line.acc').count() === 4, 'four access links (duplicate ignored)');

  // mark A1 as exterior via inspector
  await pg.getByRole('button', { name: 'Select' }).first().click();
  const [x, y] = await node('A1'); await pg.mouse.click(x, y);
  await pg.getByLabel('Exterior').check();
  await pg.waitForTimeout(100);
  ok((await pg.locator('.notes').textContent()).includes('exterior (default)'), 'exterior becomes default origin');
  // types: A2,A3,A4 ring → C; A1 leaf → A
  const t = await pg.$$eval('tbody tr[data-row]', trs => Object.fromEntries(trs.map(tr => [tr.children[0].textContent.trim().split(' ')[0], tr.children[8].textContent.trim()])));
  ok(t.A1 === 'A' && t.A2 === 'C' && t.A3 === 'C' && t.A4 === 'C', 'types ' + JSON.stringify(t));
  // summary: one bar per type, the share on hover
  await expect(pg.locator('.type-row')).toHaveCount(4);
  await expect(pg.locator('.type-row[data-type="C"] .bar-cell').first()).toHaveAttribute('title', 'Type C: 3 of 3 spaces (100%)'); // the exterior is left out of summaries
  await expect(pg.locator('.type-row[data-type="B"] .pct').first()).toHaveText('0%');

  // undo / redo
  await pg.keyboard.press('Control+z');
  await pg.waitForTimeout(100);
  ok((await pg.locator('.notes').textContent()).includes('Choose an origin'), 'undo removes exterior');
  await pg.keyboard.press('Control+Shift+z');
  await pg.waitForTimeout(100);
  ok((await pg.locator('.notes').textContent()).includes('exterior (default)'), 'redo restores exterior');

  // select two + L unlinks A3-A4
  await pg.mouse.click(...(await node('A3')));
  await pg.keyboard.down('Shift'); await pg.mouse.click(...(await node('A4'))); await pg.keyboard.up('Shift');
  await pg.keyboard.press('l');
  ok(await pg.locator('svg[aria-label="Plan view"] line.acc').count() === 3, 'select two + L toggles link off');
  await pg.keyboard.press('l');
  ok(await pg.locator('svg[aria-label="Plan view"] line.acc').count() === 4, 'and on again');

  // drag-move a node, then undo
  const before = await node('A4');
  await pg.mouse.move(...before); await pg.mouse.down(); await pg.mouse.move(before[0] + 60, before[1] + 20, { steps: 5 }); await pg.mouse.up();
  const after = await node('A4');
  ok(Math.abs(after[0] - before[0] - 60) < 3, 'node moved by drag');
  await pg.keyboard.press('Control+z');
  const back = await node('A4');
  ok(Math.abs(back[0] - before[0]) < 3, 'undo restores position');

  // multiple origins
  await pg.getByRole('button', { name: 'Pick origins' }).click();
  const jnode = async (label: string): Promise<[number, number]> => { const r = await pg.locator(`svg[aria-label="Justified graph"] g[aria-label="${label}"] circle.node`).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  await pg.mouse.click(...(await jnode('A3')));
  ok((await pg.locator('.notes').textContent()).includes('Origin: A3'), 'picking replaces default origin');
  await pg.mouse.click(...(await jnode('A1')));
  ok((await pg.locator('.notes').textContent()).includes('extends the classic J-graph'), 'multi-origin notice');
  await pg.getByRole('button', { name: 'Pick origins' }).click();

  // groups
  await pg.getByRole('button', { name: '+ Add group' }).click();
  await pg.mouse.click(...(await node('A3')));
  await pg.locator('#grp').selectOption({ label: 'Group 1' });
  ok((await pg.locator('tbody tr[data-row="n3"] td').nth(1).textContent()).trim() === 'Group 1', 'group assigned');
  ok(await pg.locator('.side table th', { hasText: 'Group 1' }).count() >= 1, 'per-group summary column');

  // help popup
  await pg.getByRole('button', { name: 'Explain: Space types A–D' }).first().click();
  ok(await pg.getByRole('dialog', { name: 'Space types A–D' }).isVisible(), 'help popup opens on click');
  await pg.keyboard.press('Escape');

  // visual layer
  await pg.getByRole('checkbox', { name: 'Show visual links layer' }).check();
  await pg.getByRole('button', { name: 'Visual link', exact: true }).click();
  await link('A1', 'A3');
  ok(await pg.locator('svg[aria-label="Plan view"] path.vis').count() === 1, 'visual link drawn');
  const typeTag = await pg.locator('svg[aria-label="Justified graph"] g[aria-label="A3"] text.type').textContent();
  ok(typeTag === 'C3', 'J-graph label type+count ' + typeTag);
  await pg.getByRole('checkbox', { name: 'Count itself' }).check();
  const typeTag2 = await pg.locator('svg[aria-label="Justified graph"] g[aria-label="A3"] text.type').textContent();
  ok(typeTag2 === 'C4', 'count itself ' + typeTag2);
  await pg.screenshot({ path: out + '03-built.png' });

  // exports
  const grab = async (menu, name) => {
    await pg.locator('summary', { hasText: menu }).click();
    const [d] = await Promise.all([pg.waitForEvent('download'), pg.getByRole('button', { name, exact: true }).click()]);
    const p = out + d.suggestedFilename(); await d.saveAs(p); return p;
  };
  const svgP = await grab('Export', 'J-graph as SVG');
  ok(fs.readFileSync(svgP, 'utf8').includes('<svg') && !fs.readFileSync(svgP, 'utf8').includes('data-ui'), 'J-graph SVG export ' + svgP);
  const pngP = await grab('Export', 'J-graph as PNG');
  ok(fs.readFileSync(pngP).slice(1, 4).toString() === 'PNG', 'J-graph PNG export');
  const planPng = await grab('Export', 'Plan view as PNG');
  ok(fs.statSync(planPng).size > 1000, 'plan PNG export');
  const csv = fs.readFileSync(await grab('Export', 'Measures table (CSV)'), 'utf8');
  ok(csv.split('\r\n')[0].startsWith('space,name,group,floor,exterior,origin,depth'), 'measures CSV');
  ok(fs.readFileSync(await grab('Export', 'Links (CSV)'), 'utf8').split('\r\n').length === 7, 'links CSV (5 links + header)');
  const saved = await grab('File', 'Save project (.jgraph.json)');
  const proj = JSON.parse(fs.readFileSync(saved, 'utf8'));
  ok(proj.format === 1 && proj.images[0].image.startsWith('data:image/png') && proj.nodes.length === 4, 'saved project file');

  // autosave survives reload
  await pg.waitForTimeout(700);
  await pg.reload(); await pg.waitForTimeout(500);
  ok(await pg.locator('tbody tr[data-row]').count() === 4, 'autosave restored after reload');

  // new project, then open saved file
  await pg.locator('summary', { hasText: 'File' }).click();
  await pg.getByRole('button', { name: 'New project' }).click();
  ok(await pg.locator('tbody tr[data-row]').count() === 0, 'new project empty');
  await pg.locator('summary', { hasText: 'File' }).click();
  const [fc2] = await Promise.all([pg.waitForEvent('filechooser'), pg.getByRole('button', { name: 'Open project…' }).click()]);
  await fc2.setFiles(saved);
  await pg.waitForTimeout(200);
  ok(await pg.locator('tbody tr[data-row]').count() === 4, 'reopened saved project');

  // delete a node
  await pg.getByRole('button', { name: 'Select', exact: true }).click();
  await pg.mouse.click(...(await node('A4')));
  await pg.keyboard.press('Delete');
  ok(await pg.locator('tbody tr[data-row]').count() === 3, 'delete key removes space');

  // methods page
  await pg.getByRole('link', { name: 'Methods' }).click();
  await pg.getByRole('heading', { name: 'Methods', exact: true }).waitFor({ timeout: 3000 }).then(() => ok(true, 'methods page'), () => ok(false, 'methods page'));
  await pg.getByRole('link', { name: /Back to the tool/ }).click();

  expect(errs).toEqual([]);
  
});
