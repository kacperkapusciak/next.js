# Porting brief

Port one Jest browser test file to e2e. Read `tests/e2e/app-dir/scss/scss-mixins/scss-mixins.e2e.ts`
for the shape and `node_modules/e2e/docs/migrate/playwright.mdx` for the API map.

## Files

- `test/<path>/<name>.test.ts` becomes `e2e-suite/tests/<path>/<name>.e2e.ts`.
- Line 1 is `// Ported from test/<path>/<name>.test.ts`. The sandbox runner reads it.
- Write only your own `.e2e.ts` files. Never edit `support/`, the config,
  `MIGRATION.md`, or anything under `test/` or `packages/`. Report a missing helper.

## Rules

- Keep every test, title, step and assertion, in the source's order. Do not
  weaken a check, add a sleep, or add a retry the source does not have.
- `nextTestSetup(options)` becomes `createNextApp({ source, setup })` with
  `beforeAll(() => next.start())` and `afterAll(() => next.stop())`. Leave out
  `files: __dirname`. Use `fileRef('app')` for `new FileRef(join(__dirname, 'app'))`.
- `next.browser(path)` becomes `openPage(browser, next, path)`. It takes
  `{ waitUntil, waitHydration }`. Like the old helper, it carries on after 10 s when
  the page never hydrates.
- `next.url` is a property. Everything else crosses a process:
  `await next.call('fetch', ...)` works only for JSON-safe values, so use
  `fetch(next.url + path)` for requests and `await next.get('cliOutput')` for output.
- Text read then compared becomes `await expect(locator).toHaveText(...)`.
- `retry(() => expect(...))` and `check()` become a retrying matcher or
  `expect.poll`. Keep the source's timeout when it sets one, 3 s for `retry`
  and 30 s for `check` otherwise.
- Checks that something did NOT happen must keep the source's waiting time.
- The old helpers take the first match. When e2e reports two matches, use
  `.first()`. In dev, the dev tools overlay adds buttons after the page's own.
- e2e has no `describe.each`: loop over the rows with `for` around
  `test.describe`, and write the titles Jest generates. `test.each` takes an
  array of rows, not a template table, and passes fixtures last.
- Conditional tests stay. Use `isNextDev` and `isTurbopack` from `support/next-app.ts` for
  conditions evaluated while collecting tests.
- `toHaveText` and `textContent()` collapse line breaks. When the source compares `\n`, poll
  `innerText()` from `support/page.ts`.
- `waitForNoRedbox()` becomes `overlay(browser).waitForNoRedbox()` (older ports use
  `expectNoRedbox()`) and `getComputedCss()` becomes
  `computedCss()` in `support/page.ts`. Never use `toBeHidden()` alone for
  the error overlay: it passes before the overlay can open.
- One-off reads of text, attributes and URLs may use a retrying matcher. A
  one-off `browser.eval` or computed style stays a single read: wait for the
  element first, then read once, so a brief loss of styles still fails.
- Keep the old helpers' element timeouts: 5 s for `elementByCss` and
  `elementById`, 10 s for `waitForElementByCss`. Inside a `retry`, that wait
  comes on top of the 3 s, so wait for the element first.
- `waitForIdleNetwork()` comes from `support/live-page.ts`.
- A `RegExp` option is passed as `regExp(/pattern/)` from `support/next-app.ts`.
- A `nextConfig` with functions cannot cross to the host. Pass the same config as
  an inline `next.config.js` string in `files`, and leave out `nextConfig`.
- `elementByCss().text()` also requires the element to be visible, and
  `toHaveText` does not. Add `await locator.waitFor()` before the text check
  wherever the element can be hidden: Suspense content, Activity, cached pages.
- `browser.locator().waitFor()` waited 60 s in the old wrapper: set it explicitly.
- Several checks inside one `retry` become `expect(async () => {...}).toPass({ timeout: 3_000 })`.
- For "the text changed", poll `textContent()` and compare. Do not use
  `not.toHaveText(old)`, which may pass while the element is missing.
- `browser.evaluate` must return a JSON value to type-check: add `return null`
  when the source returns nothing. A string must be one expression: `a = b; null`
  is a syntax error, so pass a function instead.
- Drop `browser.close()`: every test gets a fresh browser context.
- Check types with `npm run typecheck`.
- For deploy-only branches, use `process.env.NEXT_TEST_MODE === 'deploy'`.
- When the source compares two live values, read them in the source's order.
- `addCookie` becomes `browser.setCookies([{ url: next.url, name, value }])`.
- `next.render$` becomes `fetch` plus `cheerio.load`, resolved from the repo root.
- A test the source skips is ported and stays skipped with its reason.

## Several files with one body

Many sources are a few lines: they set `process.env` or an option, then run a shared
`*.util.ts` or another `.test.ts`. Port the body once as a function in a
`*.util.ts` beside the ports (`export function registerX({ source, ... })`), and have
every `.e2e.ts` call it with its own title, `source` and options. Never import one
`.e2e.ts` from another. `process.env.X = '...'` becomes `hostEnv: { X: '...' }` on
`createNextApp`, plus a parameter where the test body reads it. Repo helpers that call
Jest's global `expect` themselves run inside `withJestState(() => ...)`.
Never set `process.env` at the top level of a test file: `e2e run <file>` loads every
test file first, so the value reaches the apps of all the others.
Functions passed to `next.call` and `next.patchFile` need no `AsyncResource.bind`.

## Helpers for the harder files

Examples, all passing: `tests/development/app-dir/edge-errors-hmr`,
`tests/e2e/app-dir/global-error/layout-error`, `tests/e2e/app-dir/segment-cache/client-params`,
`tests/e2e/app-dir/remove-console`, `tests/e2e/app-dir/actions/app-action-form-state.e2e.ts`,
`tests/development/acceptance-app/ReactRefreshModule.e2e.ts`,
`tests/e2e/app-dir/next-after-dev-validation`.

- `openPage` takes the old `next.browser` options (`beforePageLoad`,
  `disableJavaScript`, `extraHTTPHeaders`, `locale`, `userAgent`, `permissions`,
  `cpuThrottleRate`, `pushErrorAsConsoleLog`, `waitUntil: 'commit'`, `baseUrl`, ...)
  and absolute URLs. `browser.loadPage(url)` is `openPage(..., { waitHydration: false })`.
  Calling it again in a test opens a new page and closes the old one, as before.
- `browser.log()` is `browserLogs(browser)` after `openPage(..., { recordLogs: true })`;
  `browserWithResponse` is `openPageWithResponse`.
- `createRouterAct` comes from `support/router-act.ts`, created in `beforePageLoad`.
  Keep every `act` call and its expectations word for word.
- Error overlay: `overlay(browser).waitForRedbox()`, `.getRedboxSource()` and so on.
  `expect(browser).toDisplayRedbox(s)` is `await expectRedbox(browser, s)`, and
  `{ browser, next }` is `expectRedbox(browser, s, { next })`. The same for
  `expectCollapsedRedbox`. `toMatchInlineSnapshot(s)` is `await expectInlineSnapshot(value, s)`.
  Copy snapshots unchanged, all from `support/overlay.ts`.
- `createSandbox(next, ...)` is `createSandbox(browser, next, ...)` from `support/overlay.ts`.
- `next.patchFile(file, content, run)` works as before. `renameFile`, `deleteFile`,
  `readFile`, `build`, `start`, `stop` go through `await next.call('build')`. With
  `skipStart: true`, `next.start()` only prepares the app: `next.call('start')` starts it.
- Gates (`support/gate.ts`): static `@force-gate X` is `{ skip: forceGate('X') }` and static
  `@gate X` is `{ fail: expectGate('X') }` on the test or describe. For conditions on
  the config (`cacheComponents`, `ppr`, ...), call `await forceGateLazy(next, 'X')` or
  `await expectGateLazy(next, 'X')` first in the body. `await gate(next, 'X')` branches.
- Other repo helpers: `loadRepoHelper('test/lib/...')`, passing `overlayBrowser(browser)`
  where they take the old browser. Importing `.ts` files under `test/` directly breaks.
- `toContainEqual(x)` is `toContain(expect.objectContaining(x))`; use `toEqual` on the
  found item when extra keys would matter.
- Act and assert through `browser`. Use `livePage()` only for what e2e has no API for.

A file that only passes on a fresh server, because it changes files or checks
cold caches, gets `// Sandbox: fresh` on line 2. One with webpack-only tests gets
`// Sandbox: webpack`. Both go on one line.

## Result

Report per file: `written`, or `blocked` with the source line and the missing
API. A port is proven when it passes 3 of 3 in a sandbox in every mode.
