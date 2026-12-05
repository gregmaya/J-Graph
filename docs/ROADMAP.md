# Roadmap

What's left, what's known to be rough, and what's next. Last updated 2026-12-05.

The v1 brief ([`docs/superpowers/specs/2026-12-04-interactive-jgraph-design.md`](superpowers/specs/2026-12-04-interactive-jgraph-design.md)) is complete, plus scenarios and their comparison, multiple floors, a home page, complete exports and an embed mode. The implementation log is in [`docs/superpowers/plans/`](superpowers/plans/).

## Open items from the brief

- **References to be checked against the originals** (Greg). The list on the home page, the Methods page and the References panel is the brief's starting list, unverified. It lives in `src/lib/references.ts`.

## Known gaps

Roughly in priority order.

1. **Firefox and Safari.** The brief requires current Chrome, Firefox and Safari on desktop; only Chromium is tested (by hand and in CI). Add `firefox` and `webkit` projects to `playwright.config.ts` and fix what they find. PNG export (an SVG drawn onto a canvas) and `-webkit-line-clamp` are the likeliest trouble spots.
2. **Spanish needs the remaining text pulled into one place.** `src/lib/strings.ts` holds most interface text, but not:
   - the Methods page (prose in `src/components/MethodsPage.svelte`);
   - the help popups (`src/lib/help.ts`, already separate, ready to translate as is);
   - default names created in the graph module: "All spaces", "No group" (`src/lib/graph/summary.ts`), "Base" (`scenarios.ts`), "Floor 1" (`types.ts`, `project.ts`). These should become keys that the interface translates, rather than English stored in files.
3. **Phones can't pinch-zoom.** `attachPanZoom` in `src/lib/viewport.svelte.ts` handles wheel and one-pointer drag only; add two-pointer pinch.
4. **Keyboard and screen readers.** Spaces in the plan and J-graph have `tabindex="-1"`, so they can't be reached by keyboard; table rows respond to clicks only. Needs a keyboard model (arrow keys between spaces, Enter to select) and labelled controls throughout.
5. **Large plan images.** Images are stored at full resolution as data URLs in the project file and the browser autosave. Offer to downscale on load (e.g. to 3000 px on the long side), and warn when a project grows past a few MB.
6. **Floors aren't aligned.** Each floor is cropped independently, so a stair isn't in the same place on two floors. Possible next steps: an alignment step (two reference points per floor), and a faint "floor below" underlay.
7. **The J-graph doesn't show floors** except by colour. Consider marking vertical links (e.g. a double line) and an optional floor label per row.
8. **The walkthrough notebook covers one floor and one scenario.** Add sections on `jgraph.scenarios`, `jgraph.compare` and `summary(floor=…)`.
9. **Python's J-graph layout** (`jgraph.jgraph_layout`) follows the same method as the tool but isn't checked against it; only the measures are cross-checked.
10. **Smaller things:**
    - Renaming and deleting scenarios and floors uses the browser's `prompt`/`confirm` dialogs.
    - Undo history is lost on reload.
    - The browser keeps one autosaved project; there's no list of recent projects.
    - The browser tests were ported from scripts and still use fixed waits in places (`waitForTimeout`), and they type-check in non-strict mode (`tests/e2e/tsconfig.json`). Moving to Playwright's auto-waiting assertions would make them faster and sturdier.
    - Single-figure exports (J-graph or plan as SVG/PNG) are bare drawings by design; the sheets (all floors, comparison) carry titles and legends. A "with legend" option for single figures may be wanted.

## Sample library

In progress; plan in [`docs/superpowers/plans/2026-12-05-samples-plan.md`](superpowers/plans/2026-12-05-samples-plan.md). Done: the format, attribution, an in-tool sample panel (search, category and level filters, preview) with one featured sample per category on the home page, Casa Río Frío, 50 ResPlan flats, territories (Spain, Europe, Colombia, Denmark, Madrid), metro networks (Glasgow, Mexico City, Madrid, London, Paris) and relational networks with no plan (Florentine families, Zachary's karate club, Les Misérables). Next: more canon buildings.

## Pipeline (from the brief, still open)

1. **Control and choice.**
2. **A second grouping axis** (e.g. building × use, as in the Tate study), shown by hue and lightness.
3. **Share by link:** the graph encoded in the URL, without the plan image. This would also let the embed show any project, not only the example.
4. **Spanish interface** (after gap 2 above).
5. **`jgraph` on PyPI** (now install-from-repo).
6. **Comparing access with and without visual links** side by side. Comparing design options and origin sets is done, through scenarios.

Done from the pipeline: multiple floors; scenario comparison; embed mode (view-only, the example; see `#/embed` in the README); the mini embed (`#/embed/mini`, one J-graph re-rooted by clicking, for the portfolio).

## How to work on it

- Measures live in `src/lib/graph/` (pure TypeScript, no DOM) and in `python/jgraph/`. Any new measure needs: a formula on the Methods page, an expected value in `fixtures/generate.py` (computed from plain NetworkX), and tests in both languages.
- Any change to the project file needs `docs/file-format.md` and `docs/jgraph.schema.json` updated; `tests/schema.test.ts` checks the example, the fixtures and the app's own saves against the schema.
- Interface text goes in `src/lib/strings.ts`.
- `npm test`, `npm run check`, `npm run test:e2e` and `pytest python` must pass; CI runs all of them.
