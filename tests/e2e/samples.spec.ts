import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import { BASE, ok, trackErrors } from './helpers';

test('sample library: in-tool panel, start from the graph or blank, attribution everywhere', async ({ page }) => {
  const pg = page;
  const errs = trackErrors(pg);
  pg.on('dialog', (d) => d.accept());
  const panel = pg.locator('aside.panel-s');
  const row = (id: string) => panel.locator(`[data-sample="${id}"]`);
  const preview = panel.locator('.preview');
  const openPanel = async () => {
    await pg.locator('header summary:has-text("File")').click();
    await pg.getByRole('button', { name: 'Load a sample…' }).click();
    await expect(panel).toBeVisible();
  };

  // home: three picks across scales, and a way into the whole library
  await pg.goto(BASE + '#/');
  await expect(pg.locator('[data-pick]')).toHaveCount(5); // one per category
  ok(await pg.locator('[data-pick] img').first().evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), 'pick thumbnail loads');
  await pg.getByRole('button', { name: /Browse all samples/ }).click();
  await expect(pg).toHaveURL(/#\/app/);
  await expect(panel).toBeVisible();
  await expect(panel.locator('.chips [role=tab]')).toHaveText(['All', 'Canon buildings', 'Everyday dwellings', 'Transport networks', 'Territories', 'Relational networks']);
  await expect(panel.locator('h3')).toHaveCount(5);

  // preview a sample: stats, thumbnail, attribution
  await row('casa-rio-frio').click();
  await expect(preview).toContainText('21 spaces · 26 links · 2 floors');
  await expect(preview).toContainText('graph included');
  ok(await preview.locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), 'thumbnail loads');

  // filters: category (colour-tagged), level, search
  const chip = panel.locator('.cat-chip', { hasText: 'Everyday dwellings' });
  await chip.click();
  const flats = panel.locator('[data-sample^="resplan-"]');
  await expect(flats).toHaveCount(50);
  await expect(row('casa-rio-frio')).toHaveCount(0);
  const chipColour = await chip.evaluate((e) => getComputedStyle(e).backgroundColor);
  await flats.first().click();
  ok((await flats.first().evaluate((e) => getComputedStyle(e).borderLeftColor)) === chipColour, 'row tagged with its category colour');
  await panel.getByLabel('Level').selectOption('beginner');
  const beginners = await flats.count();
  ok(beginners > 0 && beginners < 50, `level filter narrows the list (${beginners})`);
  await panel.getByLabel('Level').selectOption('all');
  await expect(preview).toContainText('ResPlan dataset');
  const spaces = Number((await preview.locator('.stats').textContent())!.match(/(\d+) spaces/)![1]);
  await preview.getByRole('button', { name: 'Start from the graph' }).click();
  await expect(panel).toHaveCount(0);
  await pg.locator('.table-pane .drawer').click();
  await expect(pg.locator('tbody tr[data-row]')).toHaveCount(spaces);
  await expect(pg.locator('.plan-pane .attr')).toContainText('ResPlan');
  ok((await pg.locator('.notes').textContent())!.includes('exterior (default)'), 'flat starts from its exterior');
  await pg.locator('.table-pane .drawer').click();

  // search, then a map sample: regions by shared border, rooted at Madrid
  await openPanel();
  await panel.getByLabel('Search samples').fill('spain communities');
  await expect(panel.locator('[data-sample]')).toHaveCount(1);
  await row('spain-communities').dblclick();
  await expect(panel).toHaveCount(0);
  await expect(pg.locator('.notes')).toContainText('Origin: MD');
  await expect(pg.locator('.plan-pane .attr')).toContainText('Natural Earth');

  // deep link, and the old gallery address opens the panel
  await pg.goto(BASE + '#/samples');
  await expect(panel).toBeVisible();
  await expect(pg).toHaveURL(/#\/app$/);
  await pg.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await pg.goto(BASE + '#/app/sample/casa-rio-frio');
  await expect(pg).toHaveURL(/#\/app$/);
  await expect(pg.locator('.plan-pane .attr')).toContainText('Fundación Rogelio Salmona');
  await expect(pg.locator('tbody tr[data-row]')).toHaveCount(0); // drawer closed
  await pg.locator('.table-pane .drawer').click();
  await expect(pg.locator('tbody tr[data-row]')).toHaveCount(21);
  ok((await pg.locator('.bar [role=tab]').count()) === 2, 'scenarios come with the graph');

  // exports carry the attribution
  const grab = async (name: string) => {
    await pg.locator('header summary:has-text("Export")').click();
    const [d] = await Promise.all([pg.waitForEvent('download'), pg.getByRole('button', { name, exact: true }).click()]);
    return fs.readFileSync((await d.path())!, 'utf8');
  };
  ok((await grab('J-graph as SVG')).includes('Fundación Rogelio Salmona'), 'J-graph SVG footer');
  ok((await grab('All floors, one sheet (SVG)')).includes('Fundación Rogelio Salmona'), 'sheet footer');
  const csv = await grab('Measures table (CSV)');
  ok(csv.startsWith('# Source: Casa en Río Frío') && csv.split('\r\n')[1].startsWith('space,'), 'CSV source line, then the header');
  await pg.locator('header summary:has-text("File")').click();
  const [sv] = await Promise.all([pg.waitForEvent('download'), pg.getByRole('button', { name: 'Save project (.jgraph.json)' }).click()]);
  const saved = JSON.parse(fs.readFileSync((await sv.path())!, 'utf8'));
  ok(saved.attribution?.sample === 'casa-rio-frio' && saved.images.length === 1, 'saved project keeps attribution and image');

  // start blank: same plans, nothing drawn, still attributed
  await openPanel();
  await row('casa-rio-frio').click();
  await preview.getByRole('button', { name: 'Start blank' }).click();
  await expect(panel).toHaveCount(0);
  await expect(pg.locator('tbody tr[data-row]')).toHaveCount(0);
  ok((await pg.locator('.floors [role=tab]').count()) === 2, 'blank start keeps both floors');
  ok(await pg.locator('svg[aria-label="Plan view"] image').count() === 1, 'and the plan image');
  ok((await pg.locator('.bar [role=tab]').count()) === 1, 'and no scenarios');
  await expect(pg.locator('.plan-pane .attr')).toContainText('Fundación Rogelio Salmona');

  // a new project drops the attribution
  await pg.locator('header summary:has-text("File")').click();
  await pg.getByRole('button', { name: 'New project' }).click();
  await expect(pg.locator('.plan-pane .attr')).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('large graphs say the drawing may be crowded, small ones do not', async ({ page }) => {
  await page.goto(BASE + '#/app/sample/madrid-barrios');
  await expect(page.locator('[data-large]')).toContainText('131 spaces');
  await page.goto(BASE + '#/app/sample/casa-rio-frio');
  page.on('dialog', (d) => d.accept());
  await expect(page.locator('.plan-pane .attr')).toContainText('Salmona');
  await expect(page.locator('[data-large]')).toHaveCount(0);
});

test('metro samples: stations carry their full names; large graphs label on hover', async ({ page }) => {
  const errs = trackErrors(page);
  await page.goto(BASE + '#/app/sample/metro-madrid-stations');
  await expect(page.locator('.plan-pane .attr')).toContainText('Wikidata');
  await expect(page.locator('[data-large]')).toContainText('242 spaces');
  await page.locator('.table-pane .drawer').click();
  await expect(page.locator('tbody tr[data-row]')).toHaveCount(242);
  await expect(page.locator('tbody .nm', { hasText: /^Sol$/ })).toHaveCount(1);
  await expect(page.locator('.notes')).toContainText('Origin: SOL');
  // large graph: small dots, labelled on hover, so the map shows through
  ok((await page.locator('svg[aria-label="Plan view"] .lbl').count()) <= 1, 'no labels on the dots (at most the one under the mouse)');
  await page.locator('svg[aria-label="Plan view"] g.nd[data-id="SOL"]').dispatchEvent('pointerenter');
  await expect(page.locator('svg[aria-label="Plan view"] .lbl.side', { hasText: 'SOL · Sol' })).toHaveCount(1);
  expect(errs).toEqual([]);
});

test('relational samples: no plan behind them, no blank start, rivals as scenarios', async ({ page }) => {
  const errs = trackErrors(page);
  await page.goto(BASE + '#/samples');
  const panel = page.locator('aside.panel-s');
  await panel.locator('.cat-chip', { hasText: 'Relational networks' }).click();
  await expect(panel.locator('[data-sample]')).toHaveCount(3);
  await panel.locator('[data-sample="florentine-families"]').click();
  await expect(panel.locator('.preview').getByRole('button', { name: 'Start blank' })).toHaveCount(0);
  await panel.locator('.preview').getByRole('button', { name: 'Start from the graph' }).click();
  await expect(page.locator('svg[aria-label="Plan view"] image')).toHaveCount(0);
  await expect(page.locator('.plan-pane .attr')).toContainText('Padgett');
  await expect(page.locator('.bar [role=tab]')).toHaveText(['from the Medici', 'from the Strozzi']);
  await expect(page.locator('.notes')).toContainText('Origin: MED');
  expect(errs).toEqual([]);
});
