import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { expectInlineSnapshot } from '../../../../support/overlay.ts'
import {
  expectNoBuildValidationErrors,
  extractBuildValidationError,
  type InstantValidationCaseContext,
} from './harness.util.ts'

type ExcludedCacheGroup =
  'all' | 'invalid-short-stale-time' | 'short-stale-time-with-suspense' | 'non-prerenderable'

export function registerAppShellExcludedCacheTests(
  ctx: InstantValidationCaseContext,
  group: ExcludedCacheGroup
) {
  const {
    isNextDev,
    navigateTo,
    warmCachesAndNavigateTo,
    restartDevServerToEnsureColdCaches,
    expectNoDevValidationErrors,
    getInstantInsight,
    prerender,
  } = ctx

  test.describe('app shell validation', () => {
    test.describe('excluded caches', () => {
      if (group === 'all' || group === 'invalid-short-stale-time') {
        test.describe('invalid - unguarded cache with a shorter-than-shell staleTime', () => {
          // Caches with `stale < MIN_SHELL_STALE` are not allowed in app shells
          // (although they are allowed in runtime prefetches).

          // TODO(app-shells): We're reporting caches that only resolve in a prefetch
          // as URL data (same as `prefetch()`) which is a bit misleading.
          // The suggested fixes might also be confusing, because they don't mention
          // that increasing `stale` would help.
          // We should improve this.

          test.beforeEach(async () => {
            await restartDevServerToEnsureColdCaches()
          })

          const routeInBrowser = '/shells/invalid-non-shell-cache'
          const routeInBuild = '/shells/(default)/invalid-non-shell-cache'

          test('with cold caches', async ({ browser }) => {
            if (isNextDev) {
              await navigateTo(browser, routeInBrowser)
              await expectInlineSnapshot(
                await getInstantInsight(browser),
                `
                 {
                   "cause": [
                     {
                       "label": "Caused by: Instant Validation",
                       "source": "app/shells/(default)/invalid-non-shell-cache/page.tsx (4:33) @ instant
                 > 4 | export const instant: Instant = {
                     |                                 ^",
                       "stack": [
                         "instant app/shells/(default)/invalid-non-shell-cache/page.tsx (4:33)",
                         "Set.forEach <anonymous>",
                       ],
                     },
                   ],
                   "description": "Next.js encountered URL data outside of Suspense.",
                   "environmentLabel": "Server",
                   "label": "Instant",
                   "source": "app/shells/(default)/invalid-non-shell-cache/page.tsx (23:9) @ PrefetchContent
                 > 23 |   await nonShellCache()
                      |         ^",
                   "stack": [
                     "PrefetchContent app/shells/(default)/invalid-non-shell-cache/page.tsx (23:9)",
                     "Page app/shells/(default)/invalid-non-shell-cache/page.tsx (17:7)",
                   ],
                 }
                `
              )
            } else {
              const result = await prerender(routeInBuild)
              await expectInlineSnapshot(
                extractBuildValidationError(result.cliOutput),
                `
                    "Error: Route "/shells/invalid-non-shell-cache": Next.js encountered URL data during prerendering or a navigation.

                    \`params\` or \`searchParams\` accessed outside of \`<Suspense>\` may prevent the navigation from being instant, leading to a slower user experience.

                    Ways to fix this:
                      - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
                      - [block] Set \`export const instant = false\` to allow a blocking route

                    Learn more: https://nextjs.org/docs/messages/instant-shell-url-data
                        at main (<anonymous>)
                        at body (<anonymous>)
                        at html (<anonymous>)
                    Build-time instant validation failed for route "/shells/invalid-non-shell-cache".
                    To get a more detailed stack trace and pinpoint the issue, try one of the following:
                      - Start the app in development mode by running \`next dev\`, then open "/shells/invalid-non-shell-cache" in your browser to investigate the error.
                      - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
                    Stopping prerender due to instant validation errors."
                  `
              )
              expect(result.exitCode).toBe(1)
            }
          })
          if (isNextDev) {
            test('with warm caches', async ({ browser }) => {
              await warmCachesAndNavigateTo(browser, routeInBrowser)

              await expectInlineSnapshot(
                await getInstantInsight(browser),
                `
                 {
                   "cause": [
                     {
                       "label": "Caused by: Instant Validation",
                       "source": "app/shells/(default)/invalid-non-shell-cache/page.tsx (4:33) @ instant
                 > 4 | export const instant: Instant = {
                     |                                 ^",
                       "stack": [
                         "instant app/shells/(default)/invalid-non-shell-cache/page.tsx (4:33)",
                         "Set.forEach <anonymous>",
                       ],
                     },
                   ],
                   "description": "Next.js encountered URL data outside of Suspense.",
                   "environmentLabel": "Server",
                   "label": "Instant",
                   "source": "app/shells/(default)/invalid-non-shell-cache/page.tsx (23:9) @ PrefetchContent
                 > 23 |   await nonShellCache()
                      |         ^",
                   "stack": [
                     "PrefetchContent app/shells/(default)/invalid-non-shell-cache/page.tsx (23:9)",
                     "Page app/shells/(default)/invalid-non-shell-cache/page.tsx (17:7)",
                   ],
                 }
                `
              )
            })
          }
        })
      }

      if (group === 'all' || group === 'short-stale-time-with-suspense') {
        test.describe('valid - cache with a shorter-than-shell staleTime with suspense', () => {
          test.beforeEach(async () => {
            await restartDevServerToEnsureColdCaches()
          })

          const routeInBrowser = '/shells/valid-non-shell-cache'
          const routeInBuild = '/shells/(default)/valid-non-shell-cache'

          test('with cold caches', async ({ browser }) => {
            if (isNextDev) {
              await navigateTo(browser, routeInBrowser)
              await expectNoDevValidationErrors(browser, await browser.url())
            } else {
              const result = await prerender(routeInBuild)
              expectNoBuildValidationErrors(result)
            }
          })
          if (isNextDev) {
            test('with warm caches', async ({ browser }) => {
              await warmCachesAndNavigateTo(browser, routeInBrowser)
              await expectNoDevValidationErrors(browser, await browser.url())
            })
          }
        })
      }

      if (group === 'all' || group === 'non-prerenderable') {
        test.describe('valid - unguarded non-prerenderable cache', () => {
          // Caches with `expire < MIN_PRERENDERABLE_EXPIRE` are not allowed
          // in static prerenders, but they're allowed in runtime prerenders,
          // so they can be used in runtime app shells.
          test.beforeEach(async () => {
            await restartDevServerToEnsureColdCaches()
          })

          const routeInBrowser = '/shells/valid-non-prerenderable-cache'
          const routeInBuild = '/shells/(default)/valid-non-prerenderable-cache'

          test('with cold caches', async ({ browser }) => {
            if (isNextDev) {
              await navigateTo(browser, routeInBrowser)
              await expectNoDevValidationErrors(browser, await browser.url())
            } else {
              const result = await prerender(routeInBuild)
              expectNoBuildValidationErrors(result)
            }
          })
          if (isNextDev) {
            test('with warm caches', async ({ browser }) => {
              await warmCachesAndNavigateTo(browser, routeInBrowser)
              await expectNoDevValidationErrors(browser, await browser.url())
            })
          }
        })
      }
    })
  })
}
