import { expect, type Page } from '@playwright/test';

export const BASE = 'http://localhost:4173/J-Graph/';

/** A named check: fails the test with the message if the condition is false. */
export function ok(cond: unknown, msg: string) {
  expect(cond, msg).toBeTruthy();
}

/** Collect page errors and console errors; assert none at the end with `expect(errs).toEqual([])`. */
export function trackErrors(pg: Page): string[] {
  const errs: string[] = [];
  pg.on('pageerror', (e) => errs.push(String(e)));
  pg.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  return errs;
}

/** CSV text without its leading "# Source: …" comment line(s), as pandas reads it with comment="#". */
export const csvBody = (csv: string) => csv.split('\r\n').filter((l) => !l.startsWith('#')).join('\r\n');
