import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import { BASE, ok, trackErrors } from './helpers';

test('sample library: gallery, start from the graph or blank, attribution everywhere', async ({ page }) => {
  const pg = page;
  const errs = trackErrors(pg);
  pg.on('dialog', (d) => d.accept());
  await pg.goto(BASE + '#/');
  await pg.getByRole('button', { name: /Start from a sample/ }).click();
  await expect(pg).toHaveURL(/#\/samples/);
  const card = pg.locator('[data-sample="casa-rio-frio"]');
  await expect(card).toBeVisible();
  ok((await card.textContent())!.includes('21 spaces · 26 links · 2 floors'), 'card shows stats');
  ok((await card.textContent())!.includes('graph included'), 'card says a graph is included');
  ok(await card.locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), 'thumbnail loads');

  // start from the provided graph
  await card.getByRole('button', { name: 'Start from the graph' }).click();
  await expect(pg).toHaveURL(/#\/app/);
  await expect(pg.locator('tbody tr[data-row]')).toHaveCount(0); // drawer closed
  await pg.locator('.table-pane .drawer').click();
  await expect(pg.locator('tbody tr[data-row]')).toHaveCount(21);
  await expect(pg.locator('.plan-pane .attr')).toContainText('Fundación Rogelio Salmona');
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
  await pg.locator('header summary:has-text("File")').click();
  await pg.getByRole('button', { name: 'Load a sample…' }).click();
  await pg.locator('[data-sample="casa-rio-frio"]').getByRole('button', { name: 'Start blank' }).click();
  await expect(pg).toHaveURL(/#\/app/);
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
