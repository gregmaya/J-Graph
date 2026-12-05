import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { BASE, csvBody, ok } from './helpers';

test('every export: sheets, PNGs and CSVs', async ({ browser }) => {
  const out = test.info().outputDir + '/';
  const dl = out;
  fs.mkdirSync(out, { recursive: true });
  const b = browser;
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const pg = await ctx.newPage();
  const errs: string[] = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await pg.goto(BASE + '#/example/casa-rio-frio');
  await pg.waitForTimeout(600);
  const grab = async (menuSel, name) => {
    await pg.locator(menuSel).click();
    const [d] = await Promise.all([pg.waitForEvent('download'), pg.getByRole('button', { name, exact: true }).click()]);
    const p = dl + d.suggestedFilename(); await d.saveAs(p); return p;
  };
  const M = 'header summary:has-text("Export")';
  const svgAll = await grab(M, 'All floors, one sheet (SVG)');
  const txt = fs.readFileSync(svgAll, 'utf8');
  ok(txt.includes('Upper level') && txt.includes('Main level') && txt.includes('Origin: X'), 'all-floors sheet has both floors and origin ' + svgAll);
  const ids = [...txt.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  ok(ids.length === new Set(ids).size, `ids unique in sheet (${ids.length})`);
  ok(txt.includes('patios') && txt.includes('Stairs and lifts'), 'legend: groups and stairs');
  ok((await pg.locator('.floors [role=tab][aria-selected=true]').textContent()) === 'Main level', 'active floor restored after export');
  const pngAll = await grab(M, 'All floors, one sheet (PNG)');
  ok(fs.readFileSync(pngAll).slice(1, 4).toString() === 'PNG' && fs.statSync(pngAll).size > 50000, 'all-floors PNG ' + fs.statSync(pngAll).size);
  const sum = fs.readFileSync(await grab(M, 'Summary: all, groups, floors (CSV)'), 'utf8');
  ok(sum.startsWith('# Source: Casa en Río Frío') && csvBody(sum).split('\r\n')[0] === 'measure,all spaces,group: patios,group: terraces,group: private,group: public (indoor),floor: Upper level,floor: Main level', 'summary CSV columns');
  ok(sum.includes('mean_md,3.085'), 'summary CSV values');
  // comparison
  await pg.getByRole('button', { name: 'Compare', exact: true }).click();
  await pg.waitForTimeout(300);
  const C = '.cmp summary:has-text("Export")';
  const js = fs.readFileSync(await grab(C, 'J-graphs A and B, one sheet (SVG)'), 'utf8');
  ok(js.includes('A · Base') && js.includes('B · no exterior') && js.includes('1 removed'), 'comparison J-graph sheet');
  const plans = await grab(C, 'Plan with changes, all floors (SVG)');
  const pt = fs.readFileSync(plans, 'utf8');
  ok(pt.includes('Upper level') && pt.includes('link removed'), 'comparison plans sheet with change legend');
  ok(await pg.locator('.cmp .drawer').getAttribute('aria-expanded') === 'false', 'drawer state restored after export');
  await grab(C, 'Plan with changes, all floors (PNG)');
  const cs = fs.readFileSync(await grab(C, 'Summary A, B and B − A (CSV)'), 'utf8');
  ok(csvBody(cs).startsWith('measure,a: Base,b: no exterior,b_minus_a,size_independent') && cs.includes('meanIntegration'), 'comparison summary CSV');
  const ct = fs.readFileSync(await grab(C, 'Changes per space (CSV)'), 'utf8');
  ok(csvBody(ct).startsWith('space,change'), 'changes per space CSV');
  expect(errs).toEqual([]);
  
});
