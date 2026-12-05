import { expect, test, type Browser, type FrameLocator, type Page } from '@playwright/test';
import fs from 'node:fs';
import { BASE, ok, trackErrors } from './helpers';

/** A stand-in for the portfolio page: a column of prose with the mini embed in an iframe. */
async function host(browser: Browser, w: number, h: number, opts: { reducedMotion?: 'reduce' } = {}) {
  const out = test.info().outputDir + '/';
  fs.mkdirSync(out, { recursive: true });
  const file = out + `host-${w}x${h}.html`;
  fs.writeFileSync(
    file,
    `<!doctype html><html><body style="margin:16px"><p>Portfolio column</p><iframe src="${BASE}#/embed/mini" title="J-Graph: Casa Río Frío" style="width:${w}px;height:${h}px;border:0"></iframe></body></html>`,
  );
  const ctx = await browser.newContext({ viewport: { width: w + 32, height: h + 80 }, reducedMotion: opts.reducedMotion ?? 'no-preference' });
  const pg = await ctx.newPage();
  const errs = trackErrors(pg);
  await pg.goto('file://' + file);
  const fr = pg.frameLocator('iframe');
  await fr.locator('svg[aria-label="Justified graph of Casa Río Frío"]').waitFor();
  return { pg, fr, errs, out };
}

const jg = (fr: FrameLocator) => fr.locator('svg[aria-label="Justified graph of Casa Río Frío"]');
const node = (fr: FrameLocator, label: string) => jg(fr).locator(`g.nd[aria-label="${label}"]`);
const cy = async (fr: FrameLocator, label: string) => Number(await node(fr, label).locator('circle.node').getAttribute('cy'));

/** True when label's circle sits lowest of all (the bottom row) and is the only one there. */
async function onBottomRow(fr: FrameLocator, label: string) {
  const ys = await jg(fr).locator('g.nd circle.node').evaluateAll((cs) => cs.map((c) => Number(c.getAttribute('cy'))));
  const y = await cy(fr, label);
  return Math.abs(y - Math.max(...ys)) < 0.5 && ys.filter((v) => Math.abs(v - y) < 0.5).length === 1;
}

async function noScrollbars(fr: FrameLocator) {
  return fr.locator('html').evaluate((el) => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth);
}

async function clickPlanSpace(fr: FrameLocator, label: string) {
  const toggle = fr.getByRole('button', { name: 'Plan', exact: true });
  if (await toggle.count()) await toggle.click();
  await fr.locator('svg[aria-label^="Plan,"]').locator(`g.pn[aria-label="${label}"] circle.node`).click({ force: true });
}

for (const [w, h] of [
  [560, 420],
  [358, 358],
] as const) {
  test(`mini embed at ${w} × ${h}`, async ({ browser }) => {
    const { pg, fr, errs, out } = await host(browser, w, h);

    // 1. the J-graph from X; nothing of the full tool
    await expect(node(fr, 'X')).toHaveAttribute('data-depth', '0');
    ok(await onBottomRow(fr, 'X'), 'X is the origin, on the bottom row');
    await expect(fr.locator('.state')).toContainText('Origin: X (exterior)');
    for (const sel of ['.toolbar', 'header', '[role=tab]', '.drawer', '.card', 'details', '.floors', '.bar'])
      ok((await fr.locator(sel).count()) === 0, `no ${sel} in the mini embed`);
    ok((await fr.getByRole('button', { name: 'Back to the entrance' }).count()) === 0, 'no reset while X is the origin');
    ok(await noScrollbars(fr), 'no scrollbars inside the iframe');
    await pg.screenshot({ path: out + `mini-${w}-x.png` });

    // 2. click C in the J-graph: C becomes the single origin, on the bottom row
    await node(fr, 'C').locator('circle.node').click();
    await expect(fr.locator('.state')).toContainText('Origin: C');
    await expect(node(fr, 'C')).toHaveAttribute('data-depth', '0');
    await expect.poll(() => onBottomRow(fr, 'C')).toBe(true);
    ok((await jg(fr).locator('g.nd[aria-pressed="true"]').count()) === 1, 'one origin at a time');
    await pg.screenshot({ path: out + `mini-${w}-c.png` });

    // 4. back to the entrance
    await fr.getByRole('button', { name: /Back to the entrance/ }).click();
    await expect(fr.locator('.state')).toContainText('Origin: X (exterior)');
    await expect.poll(() => onBottomRow(fr, 'X')).toBe(true);
    ok((await fr.getByRole('button', { name: /Back to the entrance/ }).count()) === 0, 'reset hides again at X');

    // 3. a space in the plan inset does the same
    await clickPlanSpace(fr, 'B');
    await expect(fr.locator('.state')).toContainText('Origin: B');
    await expect.poll(() => onBottomRow(fr, 'B')).toBe(true);

    // keyboard: Tab to a space, Enter makes it the origin
    await node(fr, 'F').focus();
    await pg.keyboard.press('Enter');
    await expect(fr.locator('.state')).toContainText('Origin: F');

    // 5. the single link to the full tool
    const link = fr.getByRole('link', { name: /Open the full tool/ });
    ok((await link.getAttribute('target')) === '_blank', 'opens a new tab');
    ok((await link.getAttribute('href'))!.endsWith('#/example/casa-rio-frio'), 'points at the example in the full tool');

    // 7. no errors, no scrollbars after use
    ok(await noScrollbars(fr), 'still no scrollbars');
    expect(errs).toEqual([]);
  });
}

test('mini embed leaves the visitor’s saved project alone', async ({ browser }) => {
  // a visitor has their own project in the full tool
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const pg: Page = await ctx.newPage();
  await pg.goto(BASE + '#/app');
  await pg.locator('input.pname').fill('My own house');
  await pg.locator('input.pname').press('Enter');
  await pg.getByRole('button', { name: 'Add space' }).click();
  const bb = (await pg.locator('svg[aria-label="Plan view"]').boundingBox())!;
  await pg.mouse.click(bb.x + 100, bb.y + 100);
  await pg.waitForTimeout(800); // autosave is debounced
  const before = await pg.evaluate(() => JSON.stringify(localStorage));

  // 6. they use the mini embed on the same site
  await pg.goto(BASE + '#/embed/mini');
  const fr = pg.locator('body');
  await fr.locator('g.nd[aria-label="C"] circle.node').click();
  await fr.locator('g.nd[aria-label="M"] circle.node').click();
  await pg.waitForTimeout(800);
  ok((await pg.evaluate(() => JSON.stringify(localStorage))) === before, 'localStorage unchanged by the mini embed');

  await pg.goto(BASE);
  await pg.reload();
  await expect(pg.getByRole('button', { name: /Continue “My own house”/ })).toBeVisible();
});

test('mini embed with reduced motion jumps instead of animating', async ({ browser }) => {
  const { fr, errs } = await host(browser, 560, 420, { reducedMotion: 'reduce' });
  await node(fr, 'C').locator('circle.node').click();
  // read the positions in the same frame as the click lands: no in-between frames
  ok(await onBottomRow(fr, 'C'), 'C is on the bottom row straight away');
  const y1 = await cy(fr, 'M');
  await new Promise((r) => setTimeout(r, 150));
  ok((await cy(fr, 'M')) === y1, 'nothing moves afterwards');
  expect(errs).toEqual([]);
});

test('mini embed animates the re-layout', async ({ browser }) => {
  const { fr } = await host(browser, 560, 420);
  const y0 = await cy(fr, 'C');
  await node(fr, 'C').locator('circle.node').click();
  await new Promise((r) => setTimeout(r, 120));
  const mid = await cy(fr, 'C');
  await expect.poll(() => onBottomRow(fr, 'C')).toBe(true);
  const y1 = await cy(fr, 'C');
  ok(mid > y0 + 1 && mid < y1 - 1, `C is between rows part-way through (${y0} → ${mid} → ${y1})`);
});

test('#/embed/<anything else> still opens the full embed', async ({ page }) => {
  await page.goto(BASE + '#/embed/other');
  await expect(page.locator('svg[aria-label="Justified graph"]')).toBeVisible();
  await expect(page.locator('.etop')).toBeVisible();
});
