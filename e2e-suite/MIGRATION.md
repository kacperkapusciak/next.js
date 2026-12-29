# Migration to e2e

Source: Playwright, driven by Jest through `test/lib/browsers/playwright.ts` (guide: https://e2e.com/docs/migrate/playwright.md, engine: https://e2e.com/docs/web.md)
e2e: `e2e-suite/e2e.config.ts`, tests `e2e-suite/tests/**/*.e2e.ts`
Start dependencies: none, each file starts its own Next.js app
Run old: `pnpm test-start-turbo <file>` or `pnpm test-dev-turbo <file>` from the repo root
Run new: `IS_TURBOPACK_TEST=1 NEXT_TEST_MODE=start npx e2e run` from `e2e-suite` (`NEXT_TEST_MODE=dev` for dev)
Harness: done, smoke `tests/e2e/app-dir/front-redirect-issue/front-redirect-issue.e2e.ts`
Defect check: off

Scope: the 1,053 `.test.ts` files under `test/{e2e,development,production}` that
call `next.browser()` or `webdriver()` (text search at b199235d). Files not
listed below are `todo`. Other tests do not use a browser and stay in Jest.

| Source | e2e | Status | Assertions (source → e2e) | Passing | Notes |
| --- | --- | --- | --- | --- | --- |
| test/e2e/router-hash-navigation/router-hash-navigation.test.ts | tests/e2e/router-hash-navigation/router-hash-navigation.e2e.ts | ported | 2 → 2 | macOS: start 3/3, dev 3/3 | |
| test/e2e/app-dir/navigation-with-queued-actions/index.test.ts | tests/e2e/app-dir/navigation-with-queued-actions/index.e2e.ts | ported | 1 → 1 | macOS: start 3/3, dev 3/3 | |
| test/e2e/app-dir/front-redirect-issue/front-redirect-issue.test.ts | tests/e2e/app-dir/front-redirect-issue/front-redirect-issue.e2e.ts | ported | 2 → 2 | macOS: start 3/3, dev 3/3 | |
| test/e2e/app-dir/scss/scss-mixins/scss-mixins.test.ts | tests/e2e/app-dir/scss/scss-mixins/scss-mixins.e2e.ts | ported | 2 → 2 | macOS: start 3/3, dev 3/3 | |
| test/development/experimental-https-server/https-server-opengraph-image.test.ts | | blocked | | | line 19 needs `ignoreHTTPSErrors`, see Gaps |
| test/development/app-dir/devtools-position/position-persistence.test.ts | | todo | | | reload with `networkidle` through `browser.goto` |
| test/e2e/app-dir/app-client-cache/client-cache.defaults.test.ts | | blocked | | | needs `createRouterAct` and an idle wait |
| test/e2e/app-dir/app-client-cache/client-cache.original.test.ts | | blocked | | | needs `createRouterAct` and an idle wait |
| test/e2e/app-dir/fetch-abort-on-refresh/fetch-abort-on-refresh.test.ts | | blocked | | | needs `back({ waitUntil: 'commit' })` and the back/forward cache; the source skips it when headless |

## Shared helpers

| Source | e2e | Used by |
| --- | --- | --- |
| `nextTestSetup` | `support/next-app.ts` `createNextApp()`, which runs the unmodified helper in `support/next-host.cjs` | all |
| `next.browser()` | `support/open.ts` `openPage()` | all |

## Gaps

- `ignoreHTTPSErrors` (guide: Planned). Workaround to try: start Chromium with
  `--ignore-certificate-errors` and attach a second target with `web({ connect })`.

To check: `createRouterAct` (88 files), error overlay
matchers (139 files), `beforePageLoad` (178 files), `// @gate` (218 files).

## Next

Run the four pilots in E2B, then port the 451 files that use none of the above.
