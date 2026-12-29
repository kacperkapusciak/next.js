# Migration to e2e

Source: Playwright, driven by Jest through `test/lib/browsers/playwright.ts` (guide: https://e2e.com/docs/migrate/playwright.md, engine: https://e2e.com/docs/web.md)
e2e: `e2e-suite/e2e.config.ts`, tests `e2e-suite/tests/**/*.e2e.ts`
Start dependencies: none, each file starts its own Next.js app
Run old: `pnpm test-start-turbo <file>` or `pnpm test-dev-turbo <file>` from the repo root
Run new: `IS_TURBOPACK_TEST=1 NEXT_TEST_MODE=start npx e2e run <file>` from `e2e-suite` (`NEXT_TEST_MODE=dev` for dev)
Run in E2B: `E2B_API_KEY=... node e2b/run.mjs --template <image> --mode all <files>`; `e2b/build-template.mjs` builds the image
Defect check: off

The old suite is unchanged and still runs. Porting rules and helpers are in `PORTING.md`.

## Scope

Every `.test.ts` and `.test.tsx` file under `test/{e2e,development,production}` that
opens a browser, directly or through a helper, at b199235d. Two groups are left out:

- `test/production/create-next-app` (94 files): command line tests that share one
  optional browser check of a computed style.
- `test/e2e/next-test`: tests the `next experimental-test` command, which runs
  Playwright itself.

Test files that never open a browser stay in Jest.

## What "proven" means

- **proven**: passed 3 of 3 in E2B, with no retries, in every mode where the file has
  tests to run. Files under `test/e2e` run in `start` and `dev`, `test/development` in
  `dev`, `test/production` in `start`.
- **skipped**: the source skips every test, so the port has only been type-checked.
- **failing**: at least one run failed. See Known failures.

A proven file can still hold tests that its source skips in these modes.

## Known failures

| Port | Mode | Jest | Cause |
| --- | --- | --- | --- |
| `development/app-dir/server-hmr/server-hmr` | dev | fails | Expects a log line that `aggregate_hmr.rs` prints only in debug builds of the native code. |
| `e2e/app-dir/cache-components-dynamic-imports/cache-components-dynamic-imports` | dev | fails | `blocking-prerender-dynamic` never appears in the output. Cause not found. |
| `e2e/app-dir/log-file/log-file` | dev | fails | The snapshot expects React's `ArrayBuffer.prototype.detached` warning, which is not logged here. Cause not found. |
| `development/app-dir/hmr-dynamic-component/hmr-dynamic-component` | dev | passes | "should not lose an edit while establishing the client HMR subscription" loses the edit every time. The port writes the file about 1 ms after the page subscribes. With a 100 ms delay it passes, so this looks like a real race that Jest is too slow to hit. Not confirmed in the Next.js source. |
| `e2e/i18n-support-fallback-rewrite-legacy/i18n-support-fallback-rewrite-legacy` | dev | passes | Intermittent: failed in 1 of 1 full runs and 1 of 10 reruns, three repeats each. The source reads the router state once after hydration, and `query` can still be empty then. The check is unchanged. |

Seen failing once and passing since, so they may be flaky:

- `next-image-new/unoptimized` (dev): 1 failure, then 30 passes.
- `cache-components-dev-streaming-short-expire-cache.partial-prefetching` (dev): 1 failure, then 18 passes.
- `use-cache-without-experimental-flag` (dev): "Server has not finished restarting". The
  old `handleStdio` decodes output chunk by chunk and can split the `✓` it waits for.

## Not exercised

- Deploy mode, Rspack and React 18 branches: ported, never run.
- Webpack: run only for files marked `// Sandbox: webpack`.
- Suite-wide `__NEXT_CACHE_COMPONENTS=true`, which the original CI runs separately. Some
  tests only run there, for example 12 of 13 in `cache-indicator` and 13 in
  `on-demand-prerender-error-boundary`.
- Tests that need a visible browser window: `fetch-abort-on-refresh`, and one each in
  `bfcache-routing` and `prefetching`.
- The real HTTPS test in `https-server-opengraph-image`.

## Differences from the source

- **Playwright is still used underneath.** e2e drives Chromium through it, and
  `support/live-page.ts` hands that page to code e2e has no API for: request
  interception, page events, and the repo's own router and error overlay helpers, which
  run unmodified.
- **Chromium 159 instead of 149** changes two expected values: `background-size` reads
  `30% auto`, and one image is 267 px instead of 266 px.
- **More lenient than the source:** the legacy image tests "should load the images" wait
  for the image URL instead of reading it once, and a few retries have a longer limit
  because the old `retry()` let its last attempt finish. Each has a comment.
- **Titles:** duplicate titles, which e2e rejects, got a suffix.
- **`openPage` with `recordLogs`** waits 100 ms after hydration, so late errors are logged
  before a test checks that there are none.

## Problems found in the original suite

Kept as they are, unless noted:

- `prerender-prefetch` compares JSON with a `Response` object.
- `parallel-routes-revalidation`, "should handle router.refresh() when called in a slot",
  compares two promises that are never awaited, so it always passes.
- `socket-io` uses one page as if it were two browsers.
- `switchable-runtime` checks output variables that are never set.
- Retries that are never awaited: `middleware-errors`, `error-hydration`,
  `missing-required-html-tags`, `css-client-side-nav-parallel-routes`.
- `css-rendering`: `toBeDefined()` also accepts `null`.
- Image "style inheritance" tests check nothing in dev, because the page throws.
- Two `rsc-redirect` tests need `NODE_ENV=production`, which the runner never sets.
- `i18n-support` static asset check and the `filesystem-cache` size check look in folders
  that dev does not use, so they check nothing there.
- `ReactRefreshRequire`: 12 of 16 tests are empty.
- `ReactRefreshLogBox-scss`: skipped, and its stored snapshots do not exist.
- `deployment-skew`: cleanup leaves the Next.js servers running. The ports stop them.

## Results

The e2e column is one run of the whole suite across parallel sandboxes. The Jest column
is one pass of each source file on the same build. Two of its failures belong to proven
ports. `native-route-go-compiler-rebuild-redbox` ran on an earlier image without Go and
passes on the current one. `create-next-app-default` still fails in Jest, 3 of 3: the
generated app's dev server crashes after a `@next/swc` version mismatch warning. Why the
port does not hit this is not known. Jest
never finishes the three `deployment-skew` files in a sandbox, because of the cleanup
problem above.

<!-- results:start -->
1531 files: 1499 proven, 5 failing, 27 skipped, 0 unproven.

| Source | Status | e2e, in E2B | Jest, in E2B |
| --- | --- | --- | --- |
| test/development/acceptance-app/ReactRefresh.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/ReactRefreshLogBox-builtins.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/ReactRefreshLogBox-error-interactions.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/ReactRefreshLogBox-exports.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/ReactRefreshLogBox-import-traces.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/ReactRefreshLogBox-scss.test.ts | skipped | dev skipped | dev passes |
| test/development/acceptance-app/ReactRefreshLogBox-server-errors.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/ReactRefreshLogBox-stack-traces.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/ReactRefreshLogBox-syntax.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/ReactRefreshLogBox.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/ReactRefreshLogBoxMisc.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/ReactRefreshModule.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/ReactRefreshRegression.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/ReactRefreshRegression.errors.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/ReactRefreshRequire.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/app-hmr-changes.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/dynamic-metadata-error.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/editor-links.test.ts | proven | dev 3/3, dev webpack 3/3 | dev passes |
| test/development/acceptance-app/error-message-url.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/error-recovery-overlay.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/error-recovery-runtime.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/error-recovery.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/hydration-error.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/invalid-imports.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/rsc-build-errors-metadata.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/rsc-build-errors-next-apis.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/rsc-build-errors-next-cache-allowed.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/rsc-build-errors-next-cache-apis.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/rsc-build-errors-poisoned-entries.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/rsc-build-errors-poisoned-imports.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/rsc-build-errors-react-apis-1.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/rsc-build-errors-react-apis-2.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/rsc-build-errors-react-apis-3.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/rsc-build-errors-react-apis-4.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/rsc-build-errors-react-apis-5.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/rsc-build-errors-react-dom-apis.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/rsc-build-errors.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/rsc-runtime-errors.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/server-components-classes.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/server-components-external-context.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/server-components-layout-and-link-hooks.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/server-components-navigation-hooks.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/server-components-react-hooks.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/server-components.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance-app/version-staleness.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/ReactRefresh.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/ReactRefreshLogBox-app-doc.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/ReactRefreshLogBox-builtins.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/ReactRefreshLogBox-error-interactions.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/ReactRefreshLogBox-error-links.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/ReactRefreshLogBox-scss.test.ts | skipped | dev skipped | dev passes |
| test/development/acceptance/ReactRefreshLogBox-stack-traces.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/ReactRefreshLogBox-syntax.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/ReactRefreshLogBox.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/ReactRefreshModule.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/ReactRefreshRegression-third-party.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/ReactRefreshRegression.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/ReactRefreshRequire.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/error-recovery-overlay.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/error-recovery-render-after-syntax.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/error-recovery.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/hydration-error-invalid-html.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/hydration-error.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/server-component-compiler-errors-in-pages.test.ts | proven | dev 3/3 | dev passes |
| test/development/acceptance/server-component-compiler-errors-next-cache-in-pages.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-aspath/app-aspath.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-config-asset-prefix/app-config-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/app-action-errors/app-action-errors-node-middleware.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/app-action-errors/app-action-errors.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/app-action-navigation-redirects-node-middleware.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/app-action-navigation-redirects.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/app-dir-allowed-dev-origins/app-dir-allowed-dev-origins.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/app-page-entry-prefetch-performance/app-page-entry-prefetch-performance.test.ts | proven | dev 3/3, dev webpack 3/3 | dev passes |
| test/development/app-dir/async-request-warnings/async-request-warnings.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/basic/basic.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/browser-log-forwarding/fixtures/error-level/error-level.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/browser-log-forwarding/fixtures/verbose-level/verbose-level.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/browser-log-forwarding/fixtures/warn-level/warn-level.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-cache-scope/cache-components-dev-cache-scope.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-errors/cache-components-dev-errors.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-errors/cache-components-dev-errors.partial-prefetching.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-fallback-validation/cache-components-dev-fallback-validation-complete.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-fallback-validation/cache-components-dev-fallback-validation-partial.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-fallback-validation/cache-components-dev-fallback-validation.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-prefetch.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-prefetch.partial-prefetching.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-private-cache.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-private-cache.partial-prefetching.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-short-expire-cache.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-short-expire-cache.partial-prefetching.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming.partial-prefetching.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.initial-load.cache-variants.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.initial-load.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.initial-load.generated-params.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.initial-load.partial-prefetching.cache-variants.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.initial-load.partial-prefetching.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.initial-load.partial-prefetching.generated-params.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.initial-load.partial-prefetching.request-data.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.initial-load.partial-prefetching.sync-io.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.initial-load.request-data.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.initial-load.sync-io.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.navigation.cache-variants.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.navigation.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.navigation.generated-params.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.navigation.partial-params.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.navigation.partial-prefetching.cache-variants.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.navigation.partial-prefetching.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.navigation.partial-prefetching.generated-params.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.navigation.partial-prefetching.private-cache.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.navigation.partial-prefetching.request-data.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.navigation.partial-prefetching.sync-io.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.navigation.request-data.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.navigation.sync-io.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.initial-load.cache-variants.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.initial-load.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.initial-load.generated-params.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.initial-load.partial-prefetching.cache-variants.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.initial-load.partial-prefetching.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.initial-load.partial-prefetching.generated-params.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.initial-load.partial-prefetching.request-data.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.initial-load.partial-prefetching.sync-io.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.initial-load.request-data.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.initial-load.sync-io.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.navigation.cache-variants.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.navigation.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.navigation.generated-params.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.navigation.partial-prefetching.cache-variants.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.navigation.partial-prefetching.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.navigation.partial-prefetching.generated-params.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.navigation.partial-prefetching.request-data.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.navigation.partial-prefetching.sync-io.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.navigation.request-data.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.navigation.sync-io.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-reused-promise/cache-components-reused-promise.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-spurious-cache-invalidation/cache-components-spurious-cache-invalidation.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-spurious-cache-invalidation/persistent-handler.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-tasks/cache-components-tasks.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-tasks/cache-components-tasks.partial-prefetching.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-tasks/cache-components-tasks.partial-prefetching.immediate.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-components-tasks/cache-components-tasks.partial-prefetching.message-port.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-indicator-partial-prefetching/cache-indicator-partial-prefetching.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/cache-indicator/cache-indicator.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/capture-console-error-owner-stack/capture-console-error-owner-stack.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/concurrent-install/concurrent-install.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/create-next-app-default/create-next-app-default.test.ts | proven | dev 3/3 | dev fails |
| test/development/app-dir/css-modules-composes-hmr/css-modules-composes-hmr.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/dev-indicator/hide-button.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/dev-indicator/route-type.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/dev-overlay-pending-version-info/dev-overlay-pending-version-info.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/dev-overlay-redbox-before-sync/dev-overlay-redbox-before-sync.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/dev-restart-warm-cache-reload/dev-restart-warm-cache-reload.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/dev-validation-worker-client-references/dev-validation-worker-client-references.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/dev-validation-worker-source-maps/dev-validation-worker-source-maps.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/devtool-copy-button/devtool-copy-button.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/devtools-position/bottom-left.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/devtools-position/bottom-right-position.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/devtools-position/default-position.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/devtools-position/position-persistence.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/devtools-position/top-left-position.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/devtools-position/top-right-position.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/dynamic-error-trace/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/ecmascript-error-title/ecmascript-error-title.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/edge-errors-hmr/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/error-overlay/async-client-component/async-client-component.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/error-overlay/duplicate-runtime-error/duplicate-runtime-error.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/error-overlay/error-ignored-frames/error-ignored-frames.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/experimental-lightningcss/experimental-lightningcss.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/externalize-node-binary-browser-error/externalize-node-binary-browser-error.test.ts | skipped | dev skipped | dev passes |
| test/development/app-dir/hmr-asset-prefix-full-url/asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-client-navigation/hmr-client-navigation.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-deleted-page/hmr-deleted-page.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-dep-accept/hmr-dep-accept.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-dynamic-component/chunk-list-subscriptions.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-dynamic-component/hmr-dynamic-component.test.ts | failing | dev fails | dev passes |
| test/development/app-dir/hmr-held-stylesheet-readded/hmr-held-stylesheet-readded.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-iframe/hmr-iframe.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-intercept-routes/hmr-intercept-routes.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-move-file/hmr-move-file.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-parallel-routes/hmr-parallel-routes.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-reconnect-before-close/hmr-reconnect-before-close.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-refetch-coalescing/hmr-refetch-coalescing.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-refresh-before-hydration/hmr-refresh-before-hydration.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-rsc-cancellation/hmr-rsc-cancellation.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-server-component-change-during-error/hmr-server-component-change-during-error.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-shared-css/hmr-shared-css.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-symlink/hmr-symlink.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hmr-trace-timing/hmr-trace-timing.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hook-function-names/hook-function-names.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/hydration-error-count/hydration-error-count.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/image-sizing-warning/image-sizing-warning.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/inline-use-server-directive-in-client/inline-use-server-directive-in-client.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/instant-insights-tab-overlay/instant-insights-tab-overlay.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/instant-navs-devtools/instant-navs-devtools-history.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/instant-navs-devtools/instant-navs-devtools-lifecycle.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/instant-navs-devtools/instant-navs-devtools-spa-controls.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/instant-navs-devtools/instant-navs-devtools-spa.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/instant-navs-devtools/instant-navs-devtools.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/instant-validation-causes/instant-validation-causes.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/instant-validation-causes/instant-validation-causes.partial-prefetching.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/instant-validation-scheduling/instant-validation-scheduling.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/interception-dynamic-segment-rebuild/interception-dynamic-segment-rebuild.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/isolated-dev-build/isolated-dev-build.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/lazy-dynamic-chunk-list-collision/lazy-dynamic-chunk-list-collision.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/lazy-dynamic-imports/lazy-dynamic-imports-server.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/lazy-dynamic-imports/lazy-dynamic-imports.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/lazy-dynamic-nested-imports/lazy-dynamic-nested-imports.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/missing-required-html-tags/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/navigation-history.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/navigation-nested.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/navigation-redirects.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/next-after-app-invalid-usage/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/next-image-https/next-image-https.test.ts | skipped | dev skipped | dev passes |
| test/development/app-dir/next-image-lcp-duplicate-src/next-image-lcp-duplicate-src.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/not-found-basic-edge.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/owner-stack-invalid-element-type/owner-stack-invalid-element-type.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/owner-stack-react-missing-key-prop/owner-stack-react-missing-key-prop.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/owner-stack/owner-stack.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/parallel-routes-navigation-trailing-slash.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/parallel-routes-navigation.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/prefetch-true-partial-warning/prefetch-true-partial-warning.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/react-performance-track/react-performance-track.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/react-performance-track/react-performance-track.partial-prefetching.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/react-performance-track/react-performance-track.partial-prefetching.immediate.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/react-performance-track/react-performance-track.partial-prefetching.message-port.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/request-insights-opentelemetry/request-insights-opentelemetry.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/request-insights/request-insights.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/request-insights/request-insights.panel.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/route-change-refetch/route-change-refetch-count.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/route-change-refetch/route-change-refetch-pages.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/route-change-refetch/route-change-refetch.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/route-interception-dynamic-trailing-slash.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/route-interception-dynamic.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/router-autoscroll-loading.test.ts | proven | dev skipped, dev webpack 3/3 | dev passes |
| test/development/app-dir/router-autoscroll-regressions.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/rsc-basic-modules.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/runtime-error-events/runtime-error-events-lifecycle.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/runtime-error-events/runtime-error-events.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/segment-explorer-globals/segment-explorer-globals.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/segment-explorer/segment-explorer-boundaries.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/segment-explorer/segment-explorer.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/serialize-circular-error/serialize-circular-error.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/server-component-next-dynamic-ssr-false/server-component-next-dynamic-ssr-false.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/server-components-hmr-cache/server-components-hmr-cache-disabled.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/server-components-hmr-cache/server-components-hmr-cache-zero-memory.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/server-components-hmr-cache/server-components-hmr-cache.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/server-hmr/server-hmr-imports.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/server-hmr/server-hmr-routes.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/server-hmr/server-hmr.test.ts | failing | dev fails | dev fails |
| test/development/app-dir/server-navigation-error/server-navigation-error.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/source-mapping/source-mapping.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/special-project-paths/special-project-paths.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/ssr-in-rsc/ssr-in-rsc-edge.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/ssr-in-rsc/ssr-in-rsc-node.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/ssr-in-rsc/ssr-in-rsc.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/ssr-only-error/ssr-only-error.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/strict-mode-enabled-by-default/strict-mode-enabled-by-default.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/turbopack-ignore-issue/turbopack-ignore-issue.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/turbopack-reexport-hmr/turbopack-reexport-hmr.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/use-cache-custom-handler-dev/use-cache-custom-handler-dev.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/use-cache-deadlock-probe/use-cache-deadlock-probe.test.ts | skipped | dev skipped | dev passes |
| test/development/app-dir/use-cache-dev/use-cache-dev.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/use-cache-errors/use-cache-errors.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/use-cache-size-zero/use-cache-size-zero.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/vulnerability-insight/vulnerability-insight.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-dir/webpack-loader-errors/webpack-loader-errors.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-document-add-hmr/app-document-add-hmr.test.ts | skipped | dev skipped | dev passes |
| test/development/app-document-remove-hmr/app-document-remove-hmr.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-hmr/hmr-env.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-hmr/hmr.test.ts | proven | dev 3/3 | dev passes |
| test/development/app-hmr/server-restart.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/allowed-dev-origins.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/asset-prefix/asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/barrel-optimization/barrel-optimization-mui.test.ts | proven | dev skipped, dev webpack 3/3 | dev passes |
| test/development/basic/barrel-optimization/barrel-optimization-tremor.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/define-class-fields/define-class-fields.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/emotion-swc/emotion-swc.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/gssp-ssr-change-reloading/test/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/hmr/basic-no-base-path-no-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/hmr/basic-no-base-path-yes-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/hmr/basic-yes-base-path-no-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/hmr/basic-yes-base-path-yes-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/hmr/error-recovery-no-base-path-no-asset-prefix.test.ts | proven | dev 3/3, dev webpack 3/3 | dev passes |
| test/development/basic/hmr/error-recovery-no-base-path-yes-asset-prefix.test.ts | proven | dev 3/3, dev webpack 3/3 | dev passes |
| test/development/basic/hmr/error-recovery-page-loads-no-base-path-no-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/hmr/error-recovery-page-loads-no-base-path-yes-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/hmr/error-recovery-page-loads-yes-base-path-no-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/hmr/error-recovery-page-loads-yes-base-path-yes-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/hmr/error-recovery-yes-base-path-no-asset-prefix.test.ts | proven | dev 3/3, dev webpack 3/3 | dev passes |
| test/development/basic/hmr/error-recovery-yes-base-path-yes-asset-prefix.test.ts | proven | dev 3/3, dev webpack 3/3 | dev passes |
| test/development/basic/hmr/full-reload-no-base-path-no-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/hmr/full-reload-no-base-path-yes-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/hmr/full-reload-yes-base-path-no-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/hmr/full-reload-yes-base-path-yes-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/hmr/hot-module-reload-no-base-path-no-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/hmr/hot-module-reload-no-base-path-yes-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/hmr/hot-module-reload-yes-base-path-no-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/hmr/hot-module-reload-yes-base-path-yes-asset-prefix.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/legacy-decorators.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/misc.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/next-dynamic/next-dynamic-babel-src-dir.test.ts | proven | dev skipped, dev webpack 3/3 | dev passes |
| test/development/basic/next-dynamic/next-dynamic-babel.test.ts | proven | dev skipped, dev webpack 3/3 | dev passes |
| test/development/basic/next-dynamic/next-dynamic-base-path.test.ts | proven | dev 3/3, dev webpack 3/3 | dev passes |
| test/development/basic/next-dynamic/next-dynamic-custom-document.test.ts | proven | dev 3/3, dev webpack 3/3 | dev passes |
| test/development/basic/next-dynamic/next-dynamic.test.ts | proven | dev 3/3, dev webpack 3/3 | dev passes |
| test/development/basic/node-builtins.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/project-directory-rename.test.ts | skipped | dev skipped | dev passes |
| test/development/basic/styled-components-disabled.test.ts | skipped | dev skipped | dev passes |
| test/development/basic/styled-components/styled-components.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/tailwind-jit.test.ts | proven | dev 3/3 | dev passes |
| test/development/basic/theme-ui/theme-ui.test.ts | proven | dev 3/3 | dev passes |
| test/development/browser-logs/browser-logs.test.ts | proven | dev 3/3 | dev passes |
| test/development/client-dev-overlay/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/client-navigation-a11y/client-navigation-a11y.test.ts | proven | dev 3/3 | dev passes |
| test/development/config-devtool-dev/config-devtool-dev.test.ts | proven | dev skipped, dev webpack 3/3 | dev passes |
| test/development/config-mjs/config-mjs.test.ts | proven | dev 3/3 | dev passes |
| test/development/config-output-export/config-output-export-fallback.test.ts | proven | dev 3/3 | dev passes |
| test/development/config-output-export/config-output-export-page-data.test.ts | proven | dev 3/3 | dev passes |
| test/development/config/config.test.ts | proven | dev 3/3 | dev passes |
| test/development/css-features/css-modules-support.test.ts | proven | dev 3/3 | dev passes |
| test/development/css-features/dev-css-handling.test.ts | proven | dev 3/3 | dev passes |
| test/development/css-hmr-unmounted-chunk/css-hmr-unmounted-chunk.test.ts | proven | dev 3/3 | dev passes |
| test/development/css-modules/css-modules.test.ts | proven | dev 3/3 | dev passes |
| test/development/dev-cache-control/dev-cache-control.test.ts | proven | dev 3/3 | dev passes |
| test/development/dev-indicator/build-indicator.test.ts | proven | dev 3/3 | dev passes |
| test/development/dev-indicator/dev-indicator.test.ts | proven | dev 3/3 | dev passes |
| test/development/dev-indicator/dev-rendering-indicator.test.ts | proven | dev 3/3 | dev passes |
| test/development/development-hmr-refresh/development-hmr-refresh.test.ts | proven | dev 3/3 | dev passes |
| test/development/dotenv-default-expansion/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/empty-object-getInitialProps/empty-object-getInitialProps.test.ts | proven | dev 3/3 | dev passes |
| test/development/error-overlay/index.test.tsx | proven | dev 3/3 | dev passes |
| test/development/experimental-https-server/https-server-opengraph-image.test.ts | proven | dev 3/3 | dev passes |
| test/development/gssp-notfound/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/gssp-redirect-with-rewrites/gssp-redirect-with-rewrites.test.ts | proven | dev 3/3 | dev passes |
| test/development/hmr-data-change-before-hydration/hmr-data-change-before-hydration.test.ts | proven | dev 3/3 | dev passes |
| test/development/hmr-data-change-during-navigation/hmr-data-change-during-navigation.test.ts | proven | dev 3/3 | dev passes |
| test/development/jsconfig-path-reloading/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/link-with-encoding/link-with-encoding.test.ts | proven | dev 3/3 | dev passes |
| test/development/lockfile/lockfile.test.ts | proven | dev 3/3 | dev passes |
| test/development/mcp-server/mcp-server-get-errors.browser.test.ts | proven | dev 3/3 | dev passes |
| test/development/mcp-server/mcp-server-get-logs.test.ts | proven | dev 3/3 | dev passes |
| test/development/mcp-server/mcp-server-get-page-metadata.test.ts | proven | dev 3/3 | dev passes |
| test/development/mcp-server/mcp-server-telemetry.test.ts | proven | dev 3/3 | dev passes |
| test/development/middleware-dev-update/middleware-dev-update.test.ts | proven | dev 3/3 | dev passes |
| test/development/middleware-errors/compilation.test.ts | proven | dev 3/3 | dev passes |
| test/development/middleware-errors/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/middleware-errors/module-loading.test.ts | proven | dev 3/3 | dev passes |
| test/development/middleware-warnings/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/next-font/build-errors.test.ts | skipped | dev skipped | dev passes |
| test/development/next-font/font-loader-in-document-error.test.ts | proven | dev 3/3 | dev passes |
| test/development/next-image-new/export-config/export-config.test.ts | proven | dev 3/3 | dev passes |
| test/development/next-image-new/invalid-image-import/invalid-image-import.test.ts | proven | dev 3/3 | dev passes |
| test/development/next-image-new/middleware/middleware-intercept.test.ts | proven | dev 3/3 | dev passes |
| test/development/next-image-new/middleware/middleware.test.ts | proven | dev 3/3 | dev passes |
| test/development/ondemand/ondemand.test.ts | proven | dev skipped, dev webpack 3/3 | dev passes |
| test/development/pages-dir/client-navigation/anchor-in-link.test.ts | proven | dev 3/3 | dev passes |
| test/development/pages-dir/client-navigation/as-path.test.ts | proven | dev 3/3 | dev passes |
| test/development/pages-dir/client-navigation/error-pages.test.ts | proven | dev 3/3 | dev passes |
| test/development/pages-dir/client-navigation/foreign-history-manipulation.test.ts | proven | dev 3/3 | dev passes |
| test/development/pages-dir/client-navigation/head.test.ts | proven | dev 3/3 | dev passes |
| test/development/pages-dir/client-navigation/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/pages-dir/client-navigation/link.test.ts | proven | dev 3/3 | dev passes |
| test/development/pages-dir/client-navigation/on-click.test.ts | proven | dev 3/3 | dev passes |
| test/development/pages-dir/client-navigation/querystring.test.ts | proven | dev 3/3 | dev passes |
| test/development/pages-dir/client-navigation/rendering-head.test.ts | proven | dev 3/3 | dev passes |
| test/development/pages-dir/client-navigation/rendering.test.ts | proven | dev 3/3 | dev passes |
| test/development/pages-dir/client-navigation/scroll.test.ts | proven | dev 3/3 | dev passes |
| test/development/pages-dir/client-navigation/shallow-routing.test.ts | proven | dev 3/3 | dev passes |
| test/development/pages-dir/client-navigation/url-hash.test.ts | proven | dev 3/3 | dev passes |
| test/development/pages-dir/custom-app-hmr/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/pages-hmr-isr-manifest-before-router/pages-hmr-isr-manifest-before-router.test.ts | proven | dev 3/3 | dev passes |
| test/development/read-only-source-hmr/test/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/repeated-dev-edits/repeated-dev-edits.test.ts | proven | dev 3/3 | dev passes |
| test/development/replayed-internal-errors/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/report-system-env-var-inlining/report-system-env-var-inlining.test.ts | proven | dev 3/3 | dev passes |
| test/development/sass-error/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/server-side-dev-errors/server-side-dev-errors.test.ts | proven | dev 3/3 | dev passes |
| test/development/skip-dev-overlay/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/tsconfig-path-reloading/added-after-start.test.ts | proven | dev 3/3 | dev passes |
| test/development/tsconfig-path-reloading/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/tsconfig-path-reloading/without-base-url-added-after-start.test.ts | proven | dev 3/3 | dev passes |
| test/development/tsconfig-path-reloading/without-base-url.test.ts | proven | dev 3/3 | dev passes |
| test/development/typescript-auto-install/index.test.ts | proven | dev 3/3 | dev passes |
| test/development/typescript-hmr/typescript-hmr.test.ts | proven | dev 3/3 | dev passes |
| test/development/watch-polling/watch-polling.test.ts | proven | dev 3/3 | dev passes |
| test/e2e/404-page-app/404-page-app.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/404-page-router/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/500-page/500-page-build-fallback.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/adapter-route-i18n/adapter-route-i18n.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir-export/test/config.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir-export/test/dynamic-missing-gsp-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir-export/test/dynamic-missing-gsp-return-shape.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir-export/test/dynamic-missing-gsp.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir-export/test/dynamicapiroute-force.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir-export/test/dynamicapiroute.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir-export/test/dynamicpage-force.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir-export/test/dynamicpage.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir-export/test/trailing-slash.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/action-forward-loop/action-forward-loop.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/action-forward-resume/action-forward-resume.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/action-in-pages-router/action-in-pages-router.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions-allowed-origins/app-action-allowed-origins.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions-allowed-origins/app-action-disallowed-origins.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions-allowed-origins/app-action-opaque-origin.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions-discarded-navigation-revert/actions-discarded-navigation-revert.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions-navigation/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions-revalidate-remount/actions-revalidate-remount.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions-streaming/actions-streaming.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions-unrecognized/actions-unrecognized.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions-unused-args/actions-unused-args.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-fetch-client-node-middleware.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-fetch-client.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-fetch-node-middleware.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-fetch.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-form-state-node-middleware.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-form-state.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-modules-node-middleware.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-modules.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-navigation-node-middleware.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-navigation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-node-middleware.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-progressive-enhancement.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-runtime-node-middleware.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-runtime.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-size-limit-invalid-node-middleware.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-size-limit-invalid.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-size-limit-multipart-errors-node-middleware.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-size-limit-multipart-errors.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-size-limit-multipart-success-node-middleware.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action-size-limit-multipart-success.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/actions/app-action.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/adapter-on-miss/adapter-on-miss.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/adapter-on-miss/adapter-on-miss.partial-prefetching.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/adapter-route-navigation/adapter-route-navigation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/adapter-rsc-query-leak/adapter-rsc-query-leak.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-a11y/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-basepath-custom-server/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-basepath/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-client-cache/client-cache-static.experimental.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-client-cache/client-cache.defaults.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-client-cache/client-cache.experimental.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-client-cache/client-cache.original.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-client-cache/client-cache.parallel-routes.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/app-compilation/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-css-pageextensions/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-css/app-css-imports.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-css/app-css-sass.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-css/index.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-custom-cache-handler-errors/app-custom-cache-handler-errors-set.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-custom-cache-handler-errors/app-custom-cache-handler-errors-shared-write-failure.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/app-custom-cache-handler-errors/app-custom-cache-handler-errors.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-edge/app-edge-invalid-reexport.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-esm-js/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-external/app-external.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-fetch-deduping-errors/app-fetch-deduping-errors.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-inline-css/index.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/app-middleware-proxy/app-middleware-proxy-in-src-dir.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-middleware-proxy/app-middleware-proxy.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-middleware/app-middleware-in-src-dir.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-middleware/app-middleware.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-new-scroll-handler-focus/app-new-scroll-handler-focus.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-prefetch-false-loading/app-prefetch-false-loading.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-prefetch-false/app-prefetch-false.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/app-prefetch-static/app-prefetch-static.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-prefetch/prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-prefetch/prefetching.stale-times.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-root-params-getters/generate-static-params-error.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-root-params-getters/generate-static-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-root-params-getters/multiple-roots.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-root-params-getters/simple.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-root-params-getters/use-cache-build.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-root-params-getters/use-cache-private.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-root-params-getters/use-cache.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-static/app-static-cache-apis.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-static/app-static-custom-handler-cache-apis.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-static/app-static-custom-handler-dev.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-static/app-static-custom-handler-fetch-cache.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-static/app-static-custom-handler-routing.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-static/app-static-custom-handler-streaming.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-static/app-static-custom-handler.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-static/app-static-dynamic-rendering.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-static/app-static-fetch-cache.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-static/app-static-fetch-policy.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-static/app-static-revalidation.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-static/app-static-routing.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-static/app-static-streaming.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app-static/app-static.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/app/app-basic-rendering-data.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app/app-basic-rendering-loading.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app/app-basic-rendering-navigation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app/app-basic-rendering-scripts.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app/app-basic-rendering.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app/app-routing-history.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/app/app-routing-layouts.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/app/app-routing-links.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/app/experimental-compile-rendering.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app/experimental-compile.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/app/useReportWebVitals.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/asset-prefix-with-basepath/asset-prefix-with-basepath.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/asset-prefix/asset-prefix.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/async-component-preload/async-component-preload.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/autoscroll-with-css-modules/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/available-chunk-groups/available-chunk-groups.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/back-before-hydration/back-before-hydration.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/back-button-download-bug/back-button-download-bug.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/back-forward-cache/back-forward-cache.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/basepath-fallback-params/basepath-fallback-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/bfcache-regression/bfcache-regression.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/binary/rsc-binary.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/bun-externals/bun-externals.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-allow-otel-spans/cache-components-allow-otel-spans.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-console/cache-components.console.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cache-components-create-component-tree/cache-components-create-component-tree.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-dynamic-imports/cache-components-dynamic-imports-outside-render.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-dynamic-imports/cache-components-dynamic-imports-server.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-dynamic-imports/cache-components-dynamic-imports.test.ts | failing | start 3/3, dev fails | start passes, dev fails |
| test/e2e/app-dir/cache-components-errors/client-hook-abort-reasons.debug-prerender.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/client-hook-abort-reasons.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/client.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/client.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/console-patch.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/error-attribution.debug-prerender.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/error-attribution.debug-prerender.partial-prefetching.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/error-attribution.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/error-attribution.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/http-access-fallback-prerender.debug-prerender.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/http-access-fallback-prerender.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/metadata-and-viewport.debug-prerender.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/metadata-and-viewport.debug-prerender.partial-prefetching.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/metadata-and-viewport.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/metadata-and-viewport.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/sync-dynamic-request.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/sync-dynamic-request.partial-prefetching.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/sync-dynamic.debug-prerender.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/sync-dynamic.debug-prerender.partial-prefetching.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/sync-dynamic.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/sync-dynamic.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/sync-io-node-crypto.debug-prerender.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/sync-io-node-crypto.debug-prerender.partial-prefetching.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/sync-io-node-crypto.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/sync-io-node-crypto.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/sync-io-time-and-random.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/sync-io-time-and-random.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/unstable-deprecations.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/use-cache-diagnostics.debug-prerender.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/use-cache-diagnostics.debug-prerender.partial-prefetching.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/use-cache-diagnostics.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/use-cache-diagnostics.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/use-cache-lifetimes.debug-prerender.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/use-cache-lifetimes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/use-cache.debug-prerender.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/use-cache.debug-prerender.partial-prefetching.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/use-cache.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-errors/use-cache.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-route-handler-errors/cache-components-route-handler-errors.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-segment-configs/cache-components-edge-deduplication.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components-segment-configs/cache-components-segment-configs.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components/cache-components.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cache-components/cache-components.server-action.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/cached-navigations-cache-warming/cached-navigations-cache-warming.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cached-navigations-sync-io/cached-navigations-sync-io.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/cached-navigations-sync-io/cached-navigations-sync-io.partial-prefetching.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/canonical-interception-routes/canonical-interception-routes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/catch-error/catch-error-react-compiler.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/catch-error/catch-error.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/catchall-parallel-routes-group/catchall-parallel-routes-group.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/catchall-specificity/catchall-specificity.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/client-params-shallow-routing/client-params-shallow-routing.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/client-reference-chunking/client-reference-chunking.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/client-reference-side-effects/client-reference-side-effects.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/concurrent-navigations/mismatching-prefetch.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/concurrent-navigations/server-patch-history.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/concurrent-router-queue/concurrent-router-queue.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/conflicting-search-and-route-params/conflicting-search-and-route-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/create-root-layout/create-root-layout.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/crypto-globally-available/crypto-globally-available.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/csp-nonce-segment-scripts/csp-nonce-segment-scripts.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-client-side-nav-parallel-routes/css-client-side-nav-parallel-routes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-loader-source-maps/css-loader-source-maps.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-media-query/css-media-query.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-modules-data-urls/css-modules-data-urls.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-modules-pure-no-check/css-modules-pure-no-check.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-modules-rsc-postcss/css-modules-rsc-postcss.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-modules-scoping/css-modules-scoping.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-order/css-order-alternate-modes.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-order/css-order-back-again-alternate-modes.test.ts | proven | start 3/3, start webpack 3/3, dev skipped, dev webpack skipped | start passes, dev passes |
| test/e2e/app-dir/css-order/css-order-back-again-graph-object.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/css-order/css-order-back-again.test.ts | proven | start 3/3, start webpack 3/3, dev skipped, dev webpack skipped | start passes, dev passes |
| test/e2e/app-dir/css-order/css-order-basic-alternate-modes.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-order/css-order-basic.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-order/css-order-graph-object.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-order/css-order-initial-load-alternate-modes.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-order/css-order-initial-load-graph-object.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-order/css-order-initial-load-pages.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-order/css-order-initial-load.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-order/css-order-side-effects-alternate-modes.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-order/css-order-side-effects-graph-object.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-order/css-order-side-effects.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/css-order/css-order.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/cssnano-colormin/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/default-error-page-ui/default-error-page-ui.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/dev-overlay/portal-not-affect-parent/portal-not-affect-parent.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/draft-mode-middleware/draft-mode-middleware.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/draft-mode-resume-data-cache/draft-mode-resume-data-cache.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/draft-mode/draft-mode.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/duplicate-layout-components/duplicate-layout-components.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/dynamic-chunk-dedupe/dynamic-chunk-dedupe.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/dynamic-css/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/dynamic-data/dynamic-data.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/dynamic-href/dynamic-href.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/dynamic-import/dynamic-import.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/dynamic-interception-route-revalidate/dynamic-interception-route-revalidate.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/dynamic-params-request-modes/dynamic-params-request-modes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/dynamic/dynamic.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ecmascript-features/turbopack/ecmascript-features-turbopack.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ecmascript-features/webpack/ecmascript-features-webpack.test.ts | proven | start skipped, start webpack 3/3, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/emotion-js/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/empty-generate-static-params/empty-generate-static-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ensure-static-config-validation/ensure-static-config-validation-navigation-and-disabled.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ensure-static-config-validation/ensure-static-config-validation-shell-and-prefetch.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ensure-static-config-validation/ensure-static-config-validation-sibling-slots.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ensure-static-config-validation/ensure-static-config-validation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ensure-static-navigation-runtime/ensure-static-navigation-runtime.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/ensure-static-navigation-runtime/ensure-static-navigation-runtime.partial-prefetching.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/ensure-static-navigation/ensure-static-navigation-client-holes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ensure-static-navigation/ensure-static-navigation-client-holes.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ensure-static-navigation/ensure-static-navigation-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ensure-static-navigation/ensure-static-navigation-params.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ensure-static-navigation/ensure-static-navigation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ensure-static-navigation/ensure-static-navigation.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/error-boundary-navigation/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/error-boundary-navigation/override-node-env.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/error-on-next-codemod-comment/error-on-next-codemod-comment.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/errors/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/explicit-parallel-route-children-detection/explicit-parallel-route-children-detection.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/explicit-parallel-route-children-known-limitations/explicit-parallel-route-children-known-limitations.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/explicit-parallel-route-children-legacy/explicit-parallel-route-children-legacy.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/explicit-parallel-route-children-viewport-known-limitation/explicit-parallel-route-children-viewport-known-limitation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/external-browser-runtime/external-browser-runtime.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/external-redirect/external-redirect.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/externalize-node-binary/externalize-node-binary.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/fallback-prefetch/fallback-prefetch.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/fallback-shell-revalidation/fallback-shell-revalidation.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/fallback-shells/fallback-shells.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/fetch-abort-on-refresh/fetch-abort-on-refresh.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/flight-native-chunks/flight-native-chunks.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/forbidden/basic/forbidden-basic.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/forbidden/default/forbidden-default.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/front-redirect-issue/front-redirect-issue.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/full-segment-emission/full-segment-emission.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/gesture-transitions/gesture-transitions.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/global-error/basic/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/global-error/catch-all/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/global-error/error-in-global-error/error-in-global-error.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/global-error/layout-error/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/global-error/with-style-import/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/global-not-found/basic/global-not-found-basic.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/global-not-found/both-present/both-present.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/global-not-found/cache-components/cache-components.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/global-not-found/css/global-not-found-css.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/global-not-found/metadata/metadata.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/global-not-found/no-root-layout/no-root-layout.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/global-not-found/not-present/not-present.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/hash-canonical-url-retry/hash-canonical-url-retry.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/hash-canonical-url/hash-canonical-url.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/hello-world/hello-world.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/hooks/hooks.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/incompatible-parallel-route-slots/incompatible-parallel-route-slots.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/initial-css-not-found/initial-css-not-found.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/initial-css-order/initial-css-order.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-navigation-testing-api/instant-navigation-testing-api-fixtures.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-navigation-testing-api/instant-navigation-testing-api-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-navigation-testing-api/instant-navigation-testing-api-scope.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-navigation-testing-api/instant-navigation-testing-api.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation-client/instant-validation-client.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation-level-default/instant-validation-level-default.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation-level-error/instant-validation-level-error.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation-level-manual-error/instant-validation-level-manual-error.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation-level-manual-warning/instant-validation-level-manual-warning.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation-level-warning/instant-validation-level-warning.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation-static-shells/instant-validation-static-shells.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation-static-shells/instant-validation-static-shells.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/app-shell-ensure-static-navigation.partial-prefetching.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/app-shell-ensure-static-params.partial-prefetching.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/app-shell-ensure-static-prefetch.partial-prefetching.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/app-shell-ensure-static.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/app-shell-validation-excluded-caches-non-prerenderable.partial-prefetching.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/app-shell-validation-excluded-caches-suspense.partial-prefetching.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/app-shell-validation-excluded-caches.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/app-shell-validation-navigation-stages.partial-prefetching.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/app-shell-validation-url-data.partial-prefetching.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/app-shell-validation.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/blocking-await-reporting.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/blocking-await-reporting.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/blocking-head-and-reporting.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/blocking-head-and-reporting.partial-prefetching.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/client-errors.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/client-errors.partial-prefetching.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/client.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/client.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/head-and-reporting.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/head-and-reporting.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/non-app-shell-validation-short-expire-cache.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/non-app-shell-validation-short-stale-cache.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/non-app-shell-validation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/parallel-slots-conditional.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/parallel-slots.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/server-errors.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/slots-and-groups-depth.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/slots-and-groups-depth.partial-prefetching.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/slots-and-groups-route-groups.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/slots-and-groups-route-groups.partial-prefetching.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/slots-and-groups.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/slots-and-groups.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/suspense-boundaries-excluded-caches.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/suspense-boundaries-excluded-caches.partial-prefetching.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/suspense-boundaries-fallbacks.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/suspense-boundaries-fallbacks.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/suspense-boundaries-loading.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/suspense-boundaries-loading.partial-prefetching.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/suspense-boundaries-url-data.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/suspense-boundaries-url-data.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/suspense-boundaries.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/suspense-boundaries.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/sync-io-and-blocking-layouts.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/sync-io-and-blocking-layouts.partial-prefetching.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/sync-io-and-blocking.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/sync-io-and-blocking.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/validation-opt-out.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/instant-validation/validation-opt-out.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/interception-dynamic-segment-middleware/interception-dynamic-segment-middleware.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/interception-dynamic-segment/interception-dynamic-segment.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/interception-dynamic-single-segment/interception-dynamic-single-segment.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/interception-middleware-rewrite/interception-middleware-rewrite.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/interception-route-prefetch-cache/interception-route-prefetch-cache.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/interception-routes-multiple-catchall/interception-routes-multiple-catchall.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/interception-routes-root-catchall/interception-routes-root-catchall.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/interception-segments-two-levels-above/interception-segments-two-levels-above.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/interoperability-with-pages/navigation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/javascript-urls/javascript-urls.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/loader-file-named-export-custom-loader-error/loader-file-named-export-custom-loader-error.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/log-file/log-file.test.ts | failing | start 3/3, dev fails | start passes, dev fails |
| test/e2e/app-dir/logging/fetch-logging-edge.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/logging/fetch-logging-short-urls.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/logging/fetch-logging.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/mdx-font-preload/mdx-font-preload.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/mdx-no-mdx-components/mdx.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/mdx/mdx.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata-icons/metadata-icons.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata-image-files/metadata-image-files.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata-navigation/metadata-navigation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata-route-like-pages/metadata-route-like-pages.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata-soft-nav-cache-components/metadata-soft-nav-cache-components.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata-static-file/metadata-static-file-dynamic-route.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata-static-file/metadata-static-file-group-route.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata-static-file/metadata-static-file-intercepting-route.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata-static-file/metadata-static-file-parallel-route.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata-static-file/metadata-static-file-root-route.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata-static-file/metadata-static-file-static-route.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata-streaming-cache-components/metadata-streaming-cache-components-custom-bots-parallel-route-metadata.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/metadata-streaming-cache-components/metadata-streaming-cache-components-custom-bots.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/metadata-streaming-cache-components/metadata-streaming-cache-components-default-bots.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/metadata-streaming-cache-components/metadata-streaming-cache-components-wildcard-bots.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/metadata-streaming-parallel-routes/metadata-streaming-parallel-routes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata-streaming-static-generation/metadata-streaming-static-generation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata-streaming/metadata-streaming.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata/metadata-routes.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata/metadata-social.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/metadata/metadata.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/middleware-matching/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/middleware-rewrite-catchall-priority-with-parallel-route/middleware-rewrite-catchall-priority-with-parallel-route.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/middleware-rsc-external-rewrite/middleware-rsc-external-rewrite.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/missing-suspense-with-csr-bailout/missing-suspense-with-browser-bailout.test.ts | proven | start 3/3, start webpack 3/3, dev skipped, dev webpack skipped | start passes, dev passes |
| test/e2e/app-dir/missing-suspense-with-csr-bailout/missing-suspense-with-csr-bailout.test.ts | proven | start 3/3, start webpack 3/3, dev skipped, dev webpack skipped | start passes, dev passes |
| test/e2e/app-dir/modal-catchall-sibling-dynamic-prefetch-loop/modal-catchall-sibling-dynamic-prefetch-loop.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/monaco-editor/monaco-editor.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/mpa-server-action-html/mpa-server-action-html.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/mpa-server-action-html/mpa-server-action-html.global-not-found.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/multi-value-search-params-stale/multi-value-search-params-stale.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/native-route-go/native-route-go-compiler-rebuild-redbox.test.ts | proven | start skipped, dev 3/3 | start passes, dev fails |
| test/e2e/app-dir/navigation-focus/navigation-focus.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/navigation-layout-suspense/navigation-layout-suspense.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/navigation-with-queued-actions/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/navigation/navigation-hash-and-history.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/navigation/navigation-redirects-and-errors.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/navigation/navigation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-after-app-api-usage/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-after-app-deploy/index.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/next-after-app-static/generate-static-params-error/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-after-app-static/generate-static-params/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-after-app/edge-interrupted.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-after-app/edge.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-after-app/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-after-app/request-context-edge-middleware.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-after-app/request-context-edge-page.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-after-app/request-context-edge-route-handler.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-after-app/request-context-nodejs-middleware.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-after-app/request-context-nodejs-page.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-after-app/request-context-nodejs-route-handler.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-after-dev-validation/next-after-dev-validation.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-after-pages/index.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-dist-client-esm-import/next-dist-client-esm-import.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-dynamic-behind-async-import/next-dynamic-behind-async-import.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-dynamic-browser-resolution/next-dynamic-browser-resolution.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-dynamic-csp-nonce/next-dynamic-csp-nonce.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-dynamic-css/next-dynamic-css.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-dynamic-preload-method/next-dynamic-preload-method.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-dynamic-shared-client-reference/next-dynamic-shared-client-reference.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-font-extensionless/next-font-extensionless.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-font/next-font.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-image-events/next-image-events.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-image-legacy-src-with-query-without-local-patterns/next-image-legacy-src-with-query-without-local-patterns.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-image-src-with-query-without-local-patterns/next-image-src-with-query-without-local-patterns.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-image/next-image-proxy.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-image/next-image.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/next-script/next-script.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/no-double-tailwind-execution/no-double-tailwind-execution.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/non-ascii-cache-tags/non-ascii-cache-tags.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/non-root-project-monorepo/non-root-project-monorepo.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/not-found-default/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/not-found-non-document/not-found-non-document.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/not-found-with-layout-and-group-not-found/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/not-found-with-nested-layouts/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/not-found-with-pages-i18n/not-found-with-pages.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/not-found/basic/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/not-found/conflict-route/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/not-found/css-precedence/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/not-found/group-route-root-not-found/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/not-found/group-route/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/on-demand-prerender-error-boundary/on-demand-prerender-error-boundary.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/optimistic-routing-inactive-parallel-slot/optimistic-routing-inactive-parallel-slot.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/optimistic-routing-parallel-catchall-prefetch-loop/optimistic-routing-parallel-catchall-prefetch-loop.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/optimistic-routing-parallel-catchall-scroll/optimistic-routing-parallel-catchall-scroll.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/optimistic-routing/optimistic-routing.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/package-json-type-commonjs/package-json-type-commonjs.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/pages-prefetch-as-app-route-base-path/pages-prefetch-as-app-route-base-path.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/pages-prefetch-as-app-route-i18n/pages-prefetch-as-app-route-i18n.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/pages-prefetch-as-app-route/pages-prefetch-as-app-route.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/pages-shallow-app-router-marker/pages-shallow-app-router-marker.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/pages-to-app-routing/cross-router-shadowing-basepath.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/pages-to-app-routing/cross-router-shadowing-catch-all.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/pages-to-app-routing/cross-router-shadowing-optional-catch-all.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/pages-to-app-routing/cross-router-shadowing.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/pages-to-app-routing/optional-catch-all-root.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/pages-to-app-routing/pages-to-app-routing.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-route-navigations/parallel-route-navigations.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/parallel-route-not-found-params/parallel-route-not-found-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-route-not-found/parallel-route-not-found.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-and-interception-basepath/parallel-routes-and-interception-basepath.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-and-interception-catchall/parallel-routes-and-interception-catchall.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-and-interception-from-root/parallel-routes-and-interception-from-root.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-and-interception-nested-dynamic-routes/parallel-routes-and-interception-nested-dynamic-routes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-and-interception/parallel-routes-and-interception-conflicting-pages.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-and-interception/parallel-routes-and-interception-trailing-slash.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-and-interception/parallel-routes-and-interception.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-and-interception/route-interception-trailing-slash.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-and-interception/route-interception.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-breadcrumbs/parallel-routes-breadcrumbs.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-catchall-children-slot/parallel-routes-catchall-children-slot.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-catchall-default/parallel-routes-catchall-default.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-catchall-dynamic-segment/parallel-routes-catchall-dynamic-segment.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-catchall-groups/parallel-routes-catchall-groups.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-catchall-slotted-non-catchalls/parallel-routes-catchall-slotted-non-catchalls.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-catchall-specificity/parallel-routes-catchall-specificity.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-catchall/parallel-routes-catchall.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-css/parallel-routes-css.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-generate-static-params/parallel-routes-generate-static-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-layouts/parallel-routes-layouts.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-leaf-segments/parallel-routes-leaf-segments.build-error.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-not-found/parallel-routes-not-found.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-pruned-matchers/parallel-routes-pruned-matchers.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-revalidation/parallel-routes-revalidation-interception.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-revalidation/parallel-routes-revalidation-refresh-dynamic.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-revalidation/parallel-routes-revalidation-refresh-regular.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-revalidation/parallel-routes-revalidation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-root-param-dynamic-child/parallel-routes-root-param-dynamic-child-gsp.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-root-param-dynamic-child/parallel-routes-root-param-dynamic-child-no-gsp.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-root-param-dynamic-child/parallel-routes-root-param-dynamic-child.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-root-slot/parallel-routes-root-slot.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-scroll-owner/parallel-routes-scroll-owner.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/parallel-routes-use-selected-layout-segment/parallel-routes-use-selected-layout-segment.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/param-matching-ensure-static-errors/param-matching-ensure-static-errors.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/param-matching-ensure-static-errors/param-matching-ensure-static-errors.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/param-matching-ensure-static/param-matching-ensure-static.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/param-matching-ensure-static/param-matching-ensure-static.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/param-matching-generators/param-matching-generators.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/param-matching-root-params/param-matching-root-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/param-matching-routing/param-matching-routing.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/params-hooks-compat/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/partial-prefetching-config/partial-prefetching-config.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/partial-prefetching-deep-propagation/partial-prefetching-deep-propagation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/partial-prefetching-segment-config/partial-prefetching-segment-config.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/phase-changes/cookies.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/pnpm-workspace-root/pnpm-workspace-root.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/postcss-asset-messages/postcss-asset-messages.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ppr-full/ppr-full.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/ppr-history-replace-state/ppr-history-replace-state.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ppr-middleware-rewrite-force-dynamic-ssg-dynamic-params/ppr-middleware-rewrite-force-dynamic-ssg-dynamic-params.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/ppr-navigations/avoid-popstate-flash/avoid-popstate-flash.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ppr-navigations/prefetch-navigation/prefetch-navigation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ppr-navigations/search-params/search-params.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/ppr-navigations/stale-prefetch-entry/stale-prefetch-entry.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/ppr-partial-hydration/ppr-partial-hydration.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/ppr-shared-runtime-csp-nonce/ppr-shared-runtime-csp-nonce.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/ppr/ppr.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/prefetch-cross-origin/prefetch-cross-origin.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/prefetch-searchparam/prefetch-searchparam.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/prefetch-true-instant/prefetch-true-instant.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/prefetching-not-found/prefetching-not-found.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/prepare-navigation/prepare-navigation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/proxy-missing-export/proxy-aliased-handler.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/proxy-missing-export/proxy-default-arrow.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/proxy-missing-export/proxy-missing-export.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/proxy-missing-export/proxy-named-arrow.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/proxy-missing-export/proxy-named-function.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/proxy-missing-export/proxy-named-middleware.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/proxy-prefix-rewrite-prefetch-loop/proxy-prefix-rewrite-prefetch-loop.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/proxy-runtime-nodejs/proxy-runtime-nodejs.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/proxy-runtime/proxy-runtime.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/random-in-sass/random-in-sass.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/redirect-rewrite-dynamic-basepath/redirect-rewrite-dynamic-basepath.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/redirect-rewrite-dynamic/redirect-rewrite-dynamic.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/reexport-client-component-metadata/reexport-client-component-metadata.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/refresh/refresh.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/remove-console/remove-console.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/resolve-extensions/resolve-extensions.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/resource-url-encoding/resource-url-encoding.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/resume-data-cache/resume-data-cache.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/resume-data-cache/resume-data-cache.partial-prefetching.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/resuming-head-runtime-search-param/resuming-head-runtime-search-param.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/revalidate-dynamic/revalidate-dynamic.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/revalidate-path-with-rewrites/revalidate-path-with-rewrites.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/revalidatetag-rsc/revalidatetag-rsc.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/rewrites-redirects/rewrites-redirects.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/root-layout-redirect/root-layout-redirect.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/root-layout/root-layout.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/route-page-manifest-bug/route-page-manifest-bug.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/router-autoscroll/router-autoscroll.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/router-disable-smooth-scroll/router-disable-smooth-scroll.optimized.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/router-stuck-dynamic-static-segment/router-stuck-dynamic-static-segment.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/rsc-basic/rsc-basic-blocking-ssr.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/rsc-basic/rsc-basic-external-browser-runtime.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/rsc-basic/rsc-basic-react-experimental.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/rsc-basic/rsc-basic.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/rsc-query-routing/rsc-query-routing.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/rsc-redirect/rsc-redirect.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/rsc-webpack-loader/rsc-webpack-loader.test.ts | proven | start skipped, start webpack 3/3, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/script-before-interactive-xss/script-before-interactive-xss.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/script-before-interactive/script-before-interactive.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/3rd-party-module/3rd-party-module.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/basic-module-additional-data/basic-module-additional-data.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/basic-module-include-paths/basic-module-include-paths.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/basic-module-prepend-data/basic-module-prepend-data.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/basic-module/basic-module.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/catch-all-module/catch-all-module.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/composes-basic/composes-basic.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/composes-external/composes-external.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/data-url/data-url.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/dev-module/dev-module.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/dynamic-route-module/dynamic-route-module.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/external-url/external-url.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/hmr-module/hmr-module.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/invalid-global-with-app/invalid-global-with-app.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/invalid-global/invalid-global.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/invalid-module-document/invalid-module-document.test.ts | proven | start skipped, start webpack 3/3, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/loader-order/loader-order.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/missing-partial/missing-partial.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/multi-global-reversed/multi-global-reversed.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/multi-global/multi-global.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/multi-page/multi-page.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/nested-global/nested-global.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/nm-module-nested/nm-module-nested.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/nm-module/nm-module.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/npm-import-bad/npm-import-bad.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/npm-import-nested/npm-import-nested.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/npm-import-tilde/npm-import-tilde.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/npm-import/npm-import.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/prod-module/prod-module.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/scss-mixins/scss-mixins.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/single-global-src/single-global-src.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/single-global/single-global.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/unused/unused.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/url-global-asset-prefix-1/url-global-asset-prefix-1.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/scss/url-global-asset-prefix-2/url-global-asset-prefix-2.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/scss/url-global-partial/url-global-partial.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/url-global/url-global.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/valid-and-invalid-global/valid-and-invalid-global.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/scss/with-styled-jsx/with-styled-jsx.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/search-params-react-key/layout-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/searchparams-reuse-loading/searchparams-reuse-loading.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache-closed-params/segment-cache-closed-params.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache-dynamic-params/segment-cache-dynamic-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/app-shell-root-params/app-shell-root-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/basic/segment-cache-basic.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/cached-navigations/cached-navigations-global-runtime.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/cached-navigations/cached-navigations-partial-prefetching.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/cached-navigations/cached-navigations-root-params.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/cached-navigations/cached-navigations.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/cdn-cache-busting/cdn-cache-busting.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/client-params/client-params.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/deployment-skew/deployment-skew-build-id.test.ts | proven | start 3/3, dev skipped | start not completed, dev passes |
| test/e2e/app-dir/segment-cache/deployment-skew/deployment-skew-deployment-id.test.ts | proven | start 3/3, dev skipped | start not completed, dev passes |
| test/e2e/app-dir/segment-cache/deployment-skew/deployment-skew-mixed.test.ts | proven | start 3/3, dev skipped | start not completed, dev passes |
| test/e2e/app-dir/segment-cache/deployment-skew/deployment-skew.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/dynamic-on-hover/dynamic-on-hover.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/encoded-slash-params/encoded-slash-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/export/segment-cache-output-export.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/force-stale/force-stale.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/headers-keyed-caches/headers-keyed-caches.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/loading-boundary-prefetch-in-flight/loading-boundary-prefetch-in-flight.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/max-prefetch-inlining/max-prefetch-inlining.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/memory-pressure/segment-cache-memory-pressure.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/metadata-search-params/metadata-search-params.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/metadata/segment-cache-metadata.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/mpa-navigations/mpa-navigations.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/no-prefetch/no-prefetch.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/optimistic-route-cache-keying-regression/optimistic-route-cache-keying-regression.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/optimistic-routing-parallel-slot-catchall-regression/optimistic-routing-parallel-slot-catchall-regression.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/optimistic-routing-redirect-prefetch-loop-regression/optimistic-routing-redirect-prefetch-loop-regression.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/optimistic-routing-rewrite-detection-regression/optimistic-routing-rewrite-detection-regression.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-app-shell-revalidation/prefetch-app-shell-revalidation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-app-shell/prefetch-app-shell.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-app-shell/prefetch-app-shell.immediate.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-app-shell/prefetch-app-shell.message-port.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-auto/prefetch-auto.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-fallback-retry/prefetch-fallback-retry.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-fallback-static/prefetch-fallback-static.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-inlining-no-cache-components/prefetch-inlining-no-cache-components.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-inlining/prefetch-inlining.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-layout-sharing/prefetch-layout-sharing.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-partial-rsc/prefetch-partial-rsc.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-runtime/prefetch-runtime-cache.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-runtime/prefetch-runtime.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-scheduling/prefetch-scheduling.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell-cache-eligibility.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell-cache-eligibility.immediate.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell-cache-eligibility.message-port.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell-requests.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell-requests.immediate.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell-requests.message-port.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell.immediate.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell.message-port.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/refresh/segment-cache-refresh.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/revalidation/segment-cache-revalidation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/runtime-prerender-cache-warming/runtime-prerender-cache-warming.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/search-params/segment-cache-question-mark-param.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/search-params/segment-cache-search-params-shared-loading-state.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/search-params/segment-cache-search-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/stale-search-params-on-replace-regression/stale-search-params-on-replace-regression.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/staleness/segment-cache-per-page-dynamic-stale-time.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/staleness/segment-cache-stale-time.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/static-shell-vary-params-regression/static-shell-vary-params-regression.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/vary-params-base-dynamic/vary-params-base-dynamic-api-revalidation.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/vary-params-base-dynamic/vary-params-base-dynamic-browser-revalidation.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/vary-params-base-dynamic/vary-params-base-dynamic.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/segment-cache/vary-params/root-params-segment-prefetch.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/segment-cache/vary-params/vary-params.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/server-action-headers-redirect/server-action-headers-redirect.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/server-action-logging/server-action-logging.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/server-actions-redirect-middleware-rewrite/server-actions-redirect-middleware-rewrite.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/server-actions-relative-redirect/server-actions-relative-redirect.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/server-source-maps/server-source-maps.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/service-worker-scopes/service-worker-scopes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/service-worker/service-worker-register.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/shallow-routing/shallow-routing.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/static-export-skew-trailing-slash/static-export-skew-trailing-slash.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/static-rsc-cache-components/static-rsc-cache-components.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/static-shell-debugging/static-shell-debugging.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/app-dir/static-siblings/static-siblings.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/static-to-partial-rsc/static-to-partial-rsc.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/streamed-cache-revalidation/streamed-cache-revalidation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/sync-io-third-party-package/sync-io-third-party-package.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/tailwind-css/tailwind-css.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/taint/process-taint.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/temporary-references/temporary-references.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/third-parties/basic.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/trailingslash/trailingslash.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/transition-indicator/transition-indicator.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/treeshake-client/treeshake-client.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/turbopack-additional-roots/turbopack-additional-roots.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/turbopack-css-url-asset-rule/turbopack-css-url-asset-rule.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/turbopack-max-chunk-size/turbopack-max-chunk-size.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/turbopack-module-federation-webpack-remote/turbopack-module-federation-webpack-remote.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/turbopack-module-type-attribute/turbopack-module-type-attribute.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/turbopack-rules-css-module-rename-as/turbopack-rules-css-module-rename-as.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/turbopack-shared-worker-cycle/turbopack-shared-worker-cycle.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/turbopack-worker-self-reference/turbopack-worker-self-reference-hmr.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/turbopack-worker-self-reference/turbopack-worker-self-reference.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/unauthorized/basic/unauthorized-basic.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/unauthorized/default/unauthorized-default.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/undefined-default-export/undefined-default-export.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/unmatched-app-pages/unmatched-app-pages.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/unstable-rethrow/unstable-rethrow.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache-after-uncached-io/use-cache-after-uncached-io.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache-close-over-function/use-cache-close-over-function.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache-configured-timeout/use-cache-configured-timeout.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache-custom-handler/use-cache-custom-handler.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache-default-handler-expire-zero/use-cache-default-handler-expire-zero.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache-hanging-inputs/use-cache-hanging-inputs.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache-hanging/use-cache-hanging-navigation.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache-hanging/use-cache-hanging.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache-private/use-cache-private.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache-search-params/use-cache-search-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache-segment-configs/use-cache-segment-configs.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache-swr/use-cache-swr-rendering.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache-swr/use-cache-swr.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache-unknown-cache-kind/use-cache-unknown-cache-kind.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache-with-server-function-props/use-cache-with-server-function-props.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache-without-experimental-flag/use-cache-without-experimental-flag.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache/use-cache-actions-and-fetch.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache/use-cache-actions-and-fetch.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache/use-cache-deduplication.partial-prefetching.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache/use-cache-draft-mode-and-diagnostics.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache/use-cache-draft-mode-and-diagnostics.partial-prefetching.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache/use-cache-metadata-and-deduplication.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache/use-cache-metadata-and-deduplication.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache/use-cache-revalidation.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache/use-cache-revalidation.partial-prefetching.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache/use-cache.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-cache/use-cache.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-offline/use-offline.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/use-params/use-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-router-bfcache-id/use-router-bfcache-id.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-selected-layout-segment-s/use-selected-layout-segment-s.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/use-server-inserted-html/use-server-inserted-html.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/view-transitions/view-transitions.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/webpack-loader-conditions/webpack-loader-conditions.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/webpack-loader-emit-file/webpack-loader-emit-file.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/webpack-loader-glslify/webpack-loader-glslify.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/webpack-loader-misc/webpack-loader-misc.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/webpack-loader-trailing-slash/webpack-loader-trailing-slash.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/worker-component-chunks/worker-component-chunks.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/app-dir/worker-module-url/worker-module-url.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/worker-relay-compiler/worker-relay-compiler.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-dir/worker/worker.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-document-import-order/app-document-import-order.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/app-document/client.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-document/csp.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/app-tree/app-tree.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/async-modules/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/auto-export/auto-export.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/basepath-root-catch-all/basepath-root-catch-all.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/basepath/basepath.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/basepath/error-pages.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/basepath/query-hash.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/basepath/router-events.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/basepath/trailing-slash.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/build-indicator/test/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/cache-handlers-upstream-wiring/non-edge-cache-components.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/children-page/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/client-404/client-404.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/client-middleware-manifest/client-middleware-manifest.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/client-shallow-routing/client-shallow-routing.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/conflicting-app-page-error/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/css-client-nav/css-client-nav.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/css-data-url-global-pages/css-data-url-global-pages.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/css-features/css-and-styled-jsx.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/css-features/css-modules-ordering.composes.test.ts | proven | start skipped, start webpack 3/3, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/css-features/css-modules-ordering.test.ts | proven | start skipped, start webpack 3/3, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/css-features/css-modules-ordering.global.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/css-hmr-initial-load-race/css-hmr-initial-load-race.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/css-hmr-pages-initial-load-race/css-hmr-pages-initial-load-race-app-edits.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/css-hmr-pages-initial-load-race/css-hmr-pages-initial-load-race-config-replacement.test.ts | proven | start skipped, dev 3/3 |  |
| test/e2e/css-hmr-pages-initial-load-race/css-hmr-pages-initial-load-race.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/css-isolated-content-type/css-isolated-content-type.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/custom-error-page-exception/custom-error-page-exception.test.ts | skipped | start skipped, dev skipped | start passes, dev passes |
| test/e2e/custom-routes-i18n/custom-routes-i18n.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/custom-routes/custom-routes.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/custom-server/custom-server.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/define/define.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/disable-static-images/disable-static-images.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/draft-mode/draft-mode.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/dynamic-optional-routing-root-fallback/dynamic-optional-routing-root-fallback.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/dynamic-route-interpolation/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/dynamic-routing-middleware/dynamic-routing-middleware-catch-all-and-assets.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/dynamic-routing-middleware/dynamic-routing-middleware.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/dynamic-routing/dynamic-routing-catch-all-and-assets.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/dynamic-routing/dynamic-routing.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/env-config/env-config.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/error-handler-not-found-req-url/error-handler-not-found-req-url.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/esm-externals/esm-externals.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/fallback-false-rewrite/fallback-false-rewrite.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/fallback-route-params/fallback-route-params.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/fetch-failures-have-good-stack-traces-in-edge-runtime/fetch-failures-have-good-stack-traces-in-edge-runtime.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/evict-after-snapshot.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/filesystem-cache-app-changes-disabled.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/filesystem-cache-app-changes-routes-disabled.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/filesystem-cache-app-changes-routes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/filesystem-cache-app-changes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/filesystem-cache-app-client-changes-disabled.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/filesystem-cache-app-client-changes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/filesystem-cache-combined-changes-disabled.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/filesystem-cache-combined-changes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/filesystem-cache-config-changes-disabled.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/filesystem-cache-config-changes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/filesystem-cache-env-changes-disabled.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/filesystem-cache-env-changes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/filesystem-cache-loaders-disabled.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/filesystem-cache-loaders.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/filesystem-cache-pages-changes-disabled.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/filesystem-cache-pages-changes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystem-cache/warm-restart-task-stats.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/filesystempublicroutes/filesystempublicroutes.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/geist-font/geist-font.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/getserversideprops-preview/getserversideprops-preview.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/getserversideprops/test/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/gssp-redirect-base-path/gssp-redirect-base-path.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/gssp-redirect/gssp-redirect.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/gtm-datalayer-xss/gtm-datalayer-xss.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/hello-world/hello-world.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/hydration/hydration.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-data-fetching-redirect/redirect-from-context.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-data-fetching-redirect/redirect.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-default-locale-redirect/i18n-default-locale-redirect.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-ignore-redirect-source-locale/redirects-with-basepath.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-ignore-redirect-source-locale/redirects.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-navigations-middleware/i18n-navigations-middleware.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-preferred-locale-detection/i18n-preferred-locale-detection.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support-base-path/i18n-support-base-path-locale-detection.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/i18n-support-base-path/i18n-support-base-path-locales-blocking-fallback-404.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support-base-path/i18n-support-base-path-locales-fallback-404.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support-base-path/i18n-support-base-path-locales-link-navigation.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support-base-path/i18n-support-base-path-locales-page-generation.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support-base-path/i18n-support-base-path-locales-page-rendering.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support-base-path/i18n-support-base-path-locales.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support-base-path/i18n-support-base-path.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support-catchall/i18n-support-catchall.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support-custom-error/i18n-support-custom-error.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support-fallback-rewrite-legacy/i18n-support-fallback-rewrite-legacy.test.ts | failing | start 3/3, dev fails | start passes, dev passes |
| test/e2e/i18n-support-fallback-rewrite/i18n-support-fallback-rewrite.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support-index-rewrite/i18n-support-index-rewrite.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support-same-page-hash-change/i18n-support-same-page-hash-change.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support/i18n-support-locales-blocking-fallback-404.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support/i18n-support-locales-fallback-404.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support/i18n-support-locales-link-navigation.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support/i18n-support-locales-page-generation.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support/i18n-support-locales-page-rendering.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support/i18n-support-locales.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support/i18n-support-trailing-slash.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/i18n-support/i18n-support.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/ignore-invalid-popstateevent/with-i18n.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/ignore-invalid-popstateevent/without-i18n.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/import-conditions/import-conditions.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/import-meta-env/import-meta-env.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/import-meta/import-meta.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/index-index/index-index-nested.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/index-index/index-index.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/initial-ref/initial-ref.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/instrumentation-client-hook/instrumentation-client-hook-inject.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/instrumentation-client-hook/instrumentation-client-hook-router.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/instrumentation-client-hook/instrumentation-client-hook.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/invalid-href/invalid-href.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/legacy-link-behavior-pages/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/legacy-link-behavior/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/legacy-link-behavior/validations.console.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/legacy-link-behavior/validations.console.partial-prefetching.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/legacy-link-behavior/validations.wrapped-link.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/legacy-link-behavior/validations.wrapped-link.partial-prefetching.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/link-on-navigate-prop/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/link-ref-app/link-ref-app.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/link-ref-pages/link-ref-pages.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/link-with-api-rewrite/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/manual-client-base-path/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-base-path/test/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-custom-matchers-basepath/test/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-custom-matchers-i18n/test/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-custom-matchers/test/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-custom-matchers/test/node-runtime.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-dynamic-basepath-matcher-rewrites/middleware-dynamic-basepath-matcher-rewrites.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-dynamic-basepath-matcher/test/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-general/test/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-general/test/node-runtime-without-i18n.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-general/test/node-runtime.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-general/test/without-i18n.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-matcher/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-redirects/test/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-redirects/test/node-runtime.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-rewrites/test/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-rewrites/test/navigation.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-shallow-link/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/middleware-trailing-slash/test/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/module-layer/module-layer.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/multi-zone/multi-zone.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/new-link-behavior/child-a-tag-error.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/new-link-behavior/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/new-link-behavior/material-ui.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/new-link-behavior/stitches.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-dynamic-css-asset-prefix/next-dynamic-css-asset-prefix.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-dynamic-css/next-dynamic-css.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-dynamic-lazy-compilation/next-dynamic-lazy-compilation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-dynamic/next-dynamic.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-font/google-fetch-error.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-font/google-font-file-fetch-error.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-font/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-form/basepath/next-form-basepath.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-form/default/app-dir.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-form/default/next-form-prefetch.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/next-form/default/pages-dir.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-head/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-forward-ref/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-legacy-src-with-query-without-local-patterns/next-image-legacy-src-with-query-without-local-patterns.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-legacy/asset-prefix/asset-prefix.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-legacy/base-path/base-path-static.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-legacy/base-path/base-path.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-legacy/default/default-diagnostics.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-legacy/default/default-rendering.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-legacy/default/default-static.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-legacy/default/default-warnings.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-legacy/default/default.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-legacy/image-from-node-modules/image-from-node-modules.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-legacy/trailing-slash/trailing-slash.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-legacy/unicode/unicode.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-legacy/unoptimized/unoptimized.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/app-dir-image-from-node-modules/app-dir-image-from-node-modules.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/app-dir-localpatterns/app-dir-localpatterns.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/app-dir-qualities/app-dir-qualities.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/app-dir/app-dir-diagnostics.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/app-dir/app-dir-fill-and-styles.test.ts | proven | start skipped, start webpack skipped, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/next-image-new/app-dir/app-dir-invalid-props.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/app-dir/app-dir-optimization-warnings.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/app-dir/app-dir-rendering.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/app-dir/app-dir-static.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/app-dir/app-dir-warnings.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/app-dir/app-dir.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/asset-prefix/asset-prefix.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/base-path/base-path-static.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/base-path/base-path.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/both-basepath-trailingslash/both-basepath-trailingslash.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/default/default-diagnostics.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/default/default-invalid-props.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/default/default-optimization-warnings.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/default/default-rendering.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/default/default-static.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/default/default-warnings.test.ts | proven | start skipped, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/default/default.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/image-from-node-modules/image-from-node-modules.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/loader-config-default-loader-with-file/loader-config-default-loader-with-file.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/loader-config-edge-runtime/loader-config-edge-runtime.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/loader-config/loader-config.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/preload-sizes/preload-sizes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/trailing-slash/trailing-slash.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/unicode/unicode.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-new/unoptimized/unoptimized.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-src-with-query-without-local-patterns/next-image-src-with-query-without-local-patterns.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-image-svgo-webpack/svgo-webpack.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-link-errors/next-link-errors.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-script/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/next-script/workers.test.ts | proven | start skipped, start webpack 3/3, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/no-page-props/no-page-props.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/node-fetch-keep-alive/node-fetch-keep-alive.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/nonce-head-manager/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/not-found-revalidate/not-found-revalidate.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/on-request-error/isr/isr.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/on-request-error/server-action-error/server-action-error.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/opentelemetry/client-trace-metadata/client-trace-metadata.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/opentelemetry/instrumentation/opentelemetry-streaming.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/pages-app-availability-boundary/pages-app-availability-boundary.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/pages-app-next-dynamic-preload/pages-app-next-dynamic-preload.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/pages-performance-mark/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/pages-ssg-data-deployment-skew/pages-ssg-data-deployment-skew-build-id.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/pages-ssg-data-deployment-skew/pages-ssg-data-deployment-skew-deployment-id.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/pages-ssg-data-deployment-skew/pages-ssg-data-deployment-skew-export.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/pages-ssg-data-deployment-skew/pages-ssg-data-deployment-skew.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/pages-turbopack-build-manifest/pages-turbopack-build-manifest.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/postcss-config-cjs/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/postcss-config-package/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/postcss-config-ts/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/prerender-fallback-encoding/prerender-fallback-encoding.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/prerender-native-module.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/prerender-preview/prerender-preview.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/prerender.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/prerendered-http-status-codes/index.test.ts | proven | start 3/3, dev skipped | start passes, dev passes |
| test/e2e/preview-fallback/preview-fallback.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/react-compiler/react-compiler.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/react-current-version/react-current-version-concurrent-edge.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/react-current-version/react-current-version-concurrent-node.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/react-current-version/react-current-version.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/reload-scroll-backforward-restoration/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/repeated-slashes/repeated-slashes-pages-404.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/repeated-slashes/repeated-slashes.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/rewrite-with-browser-history/rewrite-with-browser-history.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/rewrites-client-resolving/rewrites-client-resolving.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/rewrites-destination-query-array/rewrites-destination-query-array.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/rewrites-has-condition/rewrites-has-condition.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/rewrites-manual-href-as/rewrites-manual-href-as.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/route-load-cancel/route-load-cancel.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/router-hash-navigation/router-hash-navigation.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/router-is-ready-app-gip/router-is-ready-app-gip.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/router-is-ready/router-is-ready.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/router-prefetch/router-prefetch.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/router-rerender/router-rerender.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/routing-server/http/docs-http-contract/docs-http-contract.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/routing-server/router/app-i18n-contract/app-i18n-contract.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/routing-server/router/docs-draft-lifecycle/docs-draft-lifecycle.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/routing-server/router/docs-router-contract/docs-router-contract.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/routing-server/router/docs-url-policy/asset-prefix-data.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/routing-server/router/filesystem-optout-contract/filesystem-optout-contract.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/script-loader/script-loader.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/scroll-back-restoration/scroll-back-restoration.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/scroll-forward-restoration/scroll-forward-restoration.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/service-worker-pages/service-worker-pages.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/shared-entry-chunk-groups/shared-entry-chunk-groups.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/skip-trailing-slash-redirect/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/socket-io/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/src-dir-support/src-dir-support.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/static-page-name/static-page-name.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/streaming-ssr-edge/streaming-ssr-edge.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/styled-jsx/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/swc-auto-polyfill-disabled/swc-auto-polyfill-disabled.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/swc-auto-polyfill/swc-auto-polyfill.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/swc-plugins/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/switchable-runtime/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/third-parties/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/trailing-slashes-href-resolving/trailing-slashes-href-resolving.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/trailing-slashes/basepath.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/trailing-slashes/with-trailing-slash.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/trailing-slashes/without-trailing-slash.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/transpile-packages/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/turbopack-css-node-process-no-loopback/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/turbopack-worker-asset-prefix/turbopack-worker-asset-prefix.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/type-module-interop/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/url-imports/url-imports.test.ts | proven | start skipped, start webpack 3/3, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/e2e/url/url.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/use-link-status/index.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/use-router-with-rewrites/use-router-with-rewrites.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/useselectedlayoutsegment-s-in-pages-router/useselectedlayoutsegment-s-in-pages-router.test.ts | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/with-router/index.test.ts | proven | start 3/3, start webpack 3/3, dev 3/3, dev webpack 3/3 | start passes, dev passes |
| test/e2e/worker-react-refresh/worker-react-refresh.test.tsx | proven | start 3/3, dev 3/3 | start passes, dev passes |
| test/e2e/worker-webpack5/worker-webpack5.test.ts | proven | start skipped, start webpack 3/3, dev skipped, dev webpack 3/3 | start passes, dev passes |
| test/production/absolute-assetprefix/absolute-assetprefix.test.ts | proven | start 3/3 | start passes |
| test/production/allow-development-build/allow-development-build.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir-prefetch-non-iso-url/index.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/action-only-fallback-resume-data-cache/action-only-fallback-resume-data-cache.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/actions-tree-shaking/client-actions-tree-shaking/client-actions-tree-shaking.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/actions-tree-shaking/reexport/reexport-edge.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/actions-tree-shaking/reexport/reexport.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/actions/app-action-body-finalize-output-standalone.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/app-fetch-patching/app-fetch-patching.test.ts | proven | start skipped, start webpack 3/3 | start passes |
| test/production/app-dir/cache-components-navigation-cache-miss/cache-components-navigation-cache-miss.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/cache-components-static-navigation/cache-components-static-navigation.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/graceful-degrade/graceful-degrade-non-bot.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/graceful-degrade/graceful-degrade.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/layout-client-async-chunks/layout-client-async-chunks.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/metadata-spread-types/metadata-spread-types.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/param-matching-ensure-static-errors/param-matching-ensure-static-errors-route-configurations.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/param-matching-ensure-static-errors/param-matching-ensure-static-errors-route-configurations.partial-prefetching.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/param-matching-ensure-static-errors/param-matching-ensure-static-errors-static-validation.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/param-matching-ensure-static-errors/param-matching-ensure-static-errors-static-validation.partial-prefetching.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/prerender-output/prerender-output.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/proxy-build-cli-output/proxy-build-cli-output.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/route-handler-manifest-size/route-handler-manifest-size.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/router-server-fast-path/router-server-fast-path.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/runtime-error-events-disabled/runtime-error-events-disabled.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/ssg-single-pass/ssg-single-pass.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/standalone-immutable-assets/standalone-immutable-assets.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/switchyard/switchyard.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/symbolic-links/symbolic-links.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/turbopack-chunk-loading-global/turbopack-chunk-loading-global.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/turbopack-chunking/turbopack-chunking-navigation.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment-build-id.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment-default.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment-durable-env-truthiness.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment-durable-env.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment-durable-reuse.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment-durable-source.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment.test.ts | proven | start 3/3 | start passes |
| test/production/app-dir/use-cache-non-deterministic-args/use-cache-non-deterministic-args.test.ts | proven | start 3/3 | start passes |
| test/production/bfcache-routing/index.test.ts | proven | start 3/3 | start passes |
| test/production/bundle-size/bundle-size.test.ts | proven | start 3/3 | start passes |
| test/production/chunk-load-failure/chunk-load-failure.test.ts | proven | start 3/3 | start passes |
| test/production/chunking/chunking.test.ts | proven | start skipped, start webpack 3/3 | start passes |
| test/production/css-features/css-compilation-rendering.test.ts | proven | start 3/3 | start passes |
| test/production/css-features/css-compilation.test.ts | proven | start 3/3 | start passes |
| test/production/css-features/css-modules-composes.test.ts | proven | start 3/3, start webpack 3/3 | start passes |
| test/production/css-features/css-modules-routes.test.ts | proven | start 3/3 | start passes |
| test/production/css-features/css-modules-support.test.ts | proven | start 3/3 | start passes |
| test/production/css-features/css-rendering.test.ts | proven | start 3/3, start webpack 3/3 | start passes |
| test/production/css-modules/css-modules-directives.test.ts | proven | start 3/3, start webpack 3/3 | start passes |
| test/production/css-modules/css-modules-routes.test.ts | proven | start 3/3 | start passes |
| test/production/css-modules/css-modules.test.ts | proven | start 3/3 | start passes |
| test/production/deployment-id-handling/deployment-id-cookie-handling.test.ts | proven | start 3/3 | start passes |
| test/production/deployment-id-handling/deployment-id-handling-custom.test.ts | proven | start 3/3 | start passes |
| test/production/deployment-id-handling/deployment-id-handling-disabled.test.ts | proven | start 3/3 | start passes |
| test/production/deployment-id-handling/deployment-id-handling-immutable.test.ts | proven | start 3/3 | start passes |
| test/production/deployment-id-handling/deployment-id-handling-runtime.test.ts | proven | start 3/3 | start passes |
| test/production/deployment-id-handling/deployment-id-handling.test.ts | proven | start 3/3 | start passes |
| test/production/document-file-dependencies/document-file-dependencies.test.ts | proven | start 3/3 | start passes |
| test/production/dynamic-css-client-navigation/dynamic-import/dynamic-import.test.ts | proven | start 3/3 | start passes |
| test/production/dynamic-css-client-navigation/next-dynamic.test.ts | proven | start 3/3 | start passes |
| test/production/dynamic-css-client-navigation/react-lazy.test.ts | proven | start 3/3 | start passes |
| test/production/emit-decorator-metadata/index.test.ts | proven | start 3/3 | start passes |
| test/production/error-hydration/error-hydration.test.ts | proven | start 3/3 | start passes |
| test/production/error-in-error/error-in-error.test.ts | proven | start 3/3 | start passes |
| test/production/error-load-fail/error-load-fail.test.ts | proven | start 3/3 | start passes |
| test/production/export-dynamic-pages/export-dynamic-pages.test.ts | proven | start 3/3 | start passes |
| test/production/export/index.test.ts | proven | start 3/3 | start passes |
| test/production/fatal-render-error/index.test.ts | proven | start 3/3 | start passes |
| test/production/future/future.test.ts | proven | start 3/3 | start passes |
| test/production/hydrate-then-render/hydrate-then-render.test.ts | proven | start 3/3 | start passes |
| test/production/middleware-prefetch/middleware-prefetch.test.ts | proven | start 3/3 | start passes |
| test/production/next-image-legacy/basic/basic.test.ts | proven | start 3/3 | start passes |
| test/production/next-image-legacy/custom-resolver/custom-resolver.test.ts | proven | start 3/3 | start passes |
| test/production/next-image-legacy/no-intersection-observer-fallback/no-intersection-observer-fallback.test.ts | proven | start 3/3 | start passes |
| test/production/next-image-legacy/react-virtualized/react-virtualized.test.ts | proven | start 3/3 | start passes |
| test/production/next-image-new/react-virtualized/react-virtualized.test.ts | proven | start 3/3 | start passes |
| test/production/next-link-legacybehavior-ref-merging/index.test.ts | proven | start 3/3 | start passes |
| test/production/optimize-server-react/optimize-server-react.test.ts | proven | start skipped, start webpack 3/3 | start passes |
| test/production/pages-dir/production/test/index.test.ts | proven | start 3/3, start webpack 3/3 | start passes |
| test/production/pages-dir/production/test/navigation.test.ts | proven | start 3/3 | start passes |
| test/production/pnpm-support/index.test.ts | proven | start 3/3 | start passes |
| test/production/polyfills/polyfills.test.ts | proven | start 3/3 | start passes |
| test/production/preload-viewport/preload-viewport.test.ts | proven | start 3/3, start webpack 3/3 | start passes |
| test/production/prerender-export/prerender-export.test.ts | proven | start 3/3 | start passes |
| test/production/prerender-prefetch/index.test.ts | proven | start 3/3 | start passes |
| test/production/production-config/production-config.test.ts | proven | start 3/3 | start passes |
| test/production/production-nav/production-nav.test.ts | proven | start 3/3 | start passes |
| test/production/query-with-encoding/query-with-encoding.test.ts | proven | start 3/3 | start passes |
| test/production/react-profiling-mode/react-profiling-mode.test.ts | proven | start 3/3 | start passes |
| test/production/remove-unused-imports/remove-unused-imports.test.ts | proven | start 3/3 | start passes |
| test/production/render-error-on-module-error/render-error-on-module-error.test.ts | proven | start 3/3 | start passes |
| test/production/render-error-on-top-level-error/render-error-on-top-level-error.test.ts | proven | start 3/3 | start passes |
| test/production/route-load-cancel-css/route-load-cancel-css.test.ts | proven | start 3/3 | start passes |
| test/production/route-load-cancel-css/route-load-cancel-css/route-load-cancel-css.test.ts | proven | start 3/3 | start passes |
| test/production/segment-config-precedence/segment-config-precedence.test.ts | proven | start 3/3, start webpack 3/3 | start passes |
| test/production/standalone-mode/basic/index.test.ts | proven | start 3/3 | start passes |
| test/production/standalone-mode/no-app-routes/index.test.ts | proven | start 3/3 | start passes |
| test/production/standalone-mode/server-action-externals/standalone-mode-server-action-externals.test.ts | proven | start 3/3 | start passes |
| test/production/standalone-mode/server-actions/standalone-mode-server-actions.test.ts | proven | start 3/3 | start passes |
| test/production/with-electron/with-electron.test.ts | proven | start 3/3 | start passes |
<!-- results:end -->
