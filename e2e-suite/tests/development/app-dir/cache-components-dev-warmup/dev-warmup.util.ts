// Ported from test/development/app-dir/cache-components-dev-warmup/dev-warmup.util.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, type NextAppOptions } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

type DevWarmupTestGroup =
  | 'cache-reads'
  | 'private-cache'
  | 'cache-lifetimes'
  | 'request-apis'
  | 'generated-params'
  | 'partial-params'
  | 'sync-io'

// Each case needs a fresh dev server. The entry files run independent cache
// and request cases in parallel for the slower fixture and load combinations.
export function runDevWarmupTests({
  source,
  hostEnv,
  hasRuntimePrefetch,
  isInitialLoad,
  testGroups,
}: Pick<NextAppOptions, 'source' | 'hostEnv'> & {
  hasRuntimePrefetch: boolean
  isInitialLoad: boolean
  testGroups: readonly DevWarmupTestGroup[]
}) {
  const partialPrefetching = !!{ ...process.env, ...hostEnv }.__NEXT_PARTIAL_PREFETCHING

  const description = hasRuntimePrefetch
    ? 'with runtime prefetch configs'
    : 'without runtime prefetch configs'

  const fixturePath = hasRuntimePrefetch
    ? 'fixtures/with-prefetch-config'
    : 'fixtures/without-prefetch-config'

  test.describe(`cache-components-dev-warmup - ${description}`, () => {
    const next = createNextApp({ source, hostEnv, setup: { files: fileRef(fixturePath) } })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    // Restart the dev server for each test to clear the in-memory cache.
    // We're testing cache-warming behavior here, so we don't want tests to interfere with each other.
    let isFirstTest = true
    test.beforeEach(async () => {
      if (isFirstTest) {
        // There's no point restarting if this is the first test.
        isFirstTest = false
        return
      }

      await next.call('stop')
      await next.call('clean')
      await next.call('start')
    })

    function assertLog(
      logs: Array<{ source: string; message: string }>,
      message: string,
      expectedEnvironment: string
    ) {
      // Match logs that contain the message, with any environment.
      const logPattern = new RegExp(
        `^(?=.*\\b${message}\\b)(?=.*\\b(Cache|Prerender|Prefetch|Server)\\b).*`
      )
      const logMessages = logs.map((log) => log.message)
      const messages = logMessages.filter((message) => logPattern.test(message))

      // If there's zero or more than one logs that match, the test is not set up correctly.
      if (messages.length === 0) {
        throw new Error(
          `Found no logs matching '${message}':\n\n${logMessages.map((s, i) => `${i}. ${s}`).join('\n')}}`
        )
      }
      if (messages.length > 1) {
        throw new Error(
          `Found multiple logs matching '${message}':\n\n${messages.map((s, i) => `${i}. ${s}`).join('\n')}`
        )
      }

      // The message should have the expected environment.
      const actualMessageText = messages[0]
      const [, actualEnvironment] = actualMessageText.match(logPattern)!
      expect([actualEnvironment, actualMessageText]).toEqual([
        expectedEnvironment,
        expect.stringContaining(message),
      ])
    }

    async function testInitialLoad(
      browser: Browser,
      path: string,
      assertLogs: () => Promise<void>
    ) {
      await openPage(browser, next, path, { recordLogs: true })

      // The initial load fills caches while streaming, so cached content
      // resolves in a later phase than it will once the caches are warm. That's
      // an accepted, non-representative tradeoff of the streaming dev render,
      // so we don't assert the logs here — this load just fills the caches.

      // We should not see any errors related to the aborted render.
      expect(await next.get<string>('cliOutput')).not.toContain(
        'AbortError: This operation was aborted'
      )

      // After a warm reload the caches are filled, so the logs resolve in the
      // correct phase.
      await openPage(browser, next, path, { recordLogs: true, waitHydration: false }) // clears old logs
      await expect(assertLogs).toPass({ timeout: 3_000 })

      expect(await next.get<string>('cliOutput')).not.toContain(
        'AbortError: This operation was aborted'
      )

      // After a revalidation the subsequent render must discard the stale cache
      // entries. This should not affect the environment labels once the caches
      // are warm again.
      await revalidatePath(path)

      // The first load after revalidation is a cold cache-miss request that we
      // stream, so its stages aren't representative; it just refills the
      // caches.
      await openPage(browser, next, path, { recordLogs: true, waitHydration: false })

      // After a warm reload the caches are filled, so the logs resolve in the
      // correct phase.
      await openPage(browser, next, path, { recordLogs: true, waitHydration: false }) // clears old logs
      await expect(assertLogs).toPass({ timeout: 3_000 })

      // We should not see any errors related to the aborted render.
      expect(await next.get<string>('cliOutput')).not.toContain(
        'AbortError: This operation was aborted'
      )
    }

    async function testNavigation(browser: Browser, path: string, assertLogs: () => Promise<void>) {
      await openPage(browser, next, '/', { recordLogs: true })

      // The initial nav fills caches while streaming, so cached content
      // resolves in a later phase than it will once the caches are warm. That's
      // an accepted, non-representative tradeoff of the streaming dev render,
      // so we don't assert the logs here — this nav just fills the caches.
      const initialNavOutputIndex = (await next.get<string>('cliOutput')).length
      await browser.locator(`a[href="${path}"]`).first().click({ timeout: 5_000 })
      // Wait for the nav's request to finish before reloading, to ensure all
      // caches were filled.
      await expect
        .poll(() => next.cliOutput.slice(initialNavOutputIndex), { timeout: 10_000 })
        .toContain(`GET ${path} 200`)

      // We should not see any errors related to the aborted render.
      expect(await next.get<string>('cliOutput')).not.toContain(
        'AbortError: This operation was aborted'
      )

      // After a warm reload + nav the caches are filled, so the logs resolve in
      // the correct phase.
      await openPage(browser, next, '/', { recordLogs: true, waitHydration: false }) // clears old logs
      await browser.locator(`a[href="${path}"]`).first().click({ timeout: 5_000 })
      await expect(assertLogs).toPass({ timeout: 3_000 })

      expect(await next.get<string>('cliOutput')).not.toContain(
        'AbortError: This operation was aborted'
      )

      // After a revalidation the subsequent render must discard the stale cache
      // entries. This should not affect the environment labels once the caches
      // are warm again.
      await revalidatePath(path)

      // The first navigation after revalidation is a cold cache-miss request
      // that we stream, so its stages aren't representative; it just refills
      // the caches. Wait for its request to finish before navigating again.
      await openPage(browser, next, '/', { recordLogs: true, waitHydration: false })
      const revalidatedNavOutputIndex = (await next.get<string>('cliOutput')).length
      await browser.locator(`a[href="${path}"]`).first().click({ timeout: 5_000 })
      await expect
        .poll(() => next.cliOutput.slice(revalidatedNavOutputIndex), { timeout: 10_000 })
        .toContain(`GET ${path} 200`)

      // After a warm reload + nav the caches are filled, so the logs resolve in
      // the correct phase.
      await openPage(browser, next, '/', { recordLogs: true, waitHydration: false }) // clears old logs
      await browser.locator(`a[href="${path}"]`).first().click({ timeout: 5_000 })
      await expect(assertLogs).toPass({ timeout: 3_000 })

      expect(await next.get<string>('cliOutput')).not.toContain(
        'AbortError: This operation was aborted'
      )
    }

    async function revalidatePath(path: string) {
      const response = await fetch(`${next.url}/revalidate?path=${encodeURIComponent(path)}`)
      if (!response.ok) {
        throw new Error(
          `Failed to revalidate path: '${path}' - server responded with status ${response.status}`
        )
      }
    }

    test.describe(isInitialLoad ? 'initial load' : 'navigation', () => {
      // Static
      const STATIC_LINK_DATA = isInitialLoad
        ? 'Prerender'
        : // If we're rendering an App Shell, static params are deferred until the PrefetchRuntime stage.
          partialPrefetching || hasRuntimePrefetch
          ? 'Prefetch'
          : 'Prerender'
      const RUNTIME_LINK_DATA = 'Prefetch'

      const runCacheReads = testGroups.includes('cache-reads')
      const runPrivateCache = testGroups.includes('private-cache')
      const runCacheLifetimes = testGroups.includes('cache-lifetimes')
      if (runCacheReads || runPrivateCache || runCacheLifetimes) {
        test.describe('cached data resolves in the correct phase', () => {
          if (runCacheReads) {
            test('cached data + cached fetch', async ({ browser }) => {
              const path = '/simple'
              const assertLogs = async () => {
                const logs = await browserLogs(browser)
                assertLog(logs, 'after cache read - layout', 'Prerender')
                assertLog(logs, 'after cache read - page', 'Prerender')
                assertLog(logs, 'after successive cache reads - page', 'Prerender')
                assertLog(logs, 'after cached fetch - layout', 'Prerender')
                assertLog(logs, 'after cached fetch - page', 'Prerender')

                assertLog(logs, 'after uncached fetch - layout', 'Server')
                assertLog(logs, 'after uncached fetch - page', 'Server')
              }

              if (isInitialLoad) {
                await testInitialLoad(browser, path, assertLogs)
              } else {
                await testNavigation(browser, path, assertLogs)
              }
            })
          }

          if (runPrivateCache) {
            test('cached data + private cache', async ({ browser }) => {
              const path = '/private-cache'

              const assertLogs = async () => {
                const logs = await browserLogs(browser)
                assertLog(logs, 'after cache read - layout', 'Prerender')
                assertLog(logs, 'after cache read - page', 'Prerender')

                // Private caches are dynamic holes in static prerenders,
                // so they shouldn't resolve in the static stage.
                assertLog(logs, 'after private cache read - page', 'Prefetch')
                assertLog(logs, 'after private cache read - layout', 'Prefetch')
                assertLog(logs, 'after successive private cache reads - page', 'Prefetch')

                assertLog(logs, 'after uncached fetch - layout', 'Server')
                assertLog(logs, 'after uncached fetch - page', 'Server')
              }

              if (isInitialLoad) {
                await testInitialLoad(browser, path, assertLogs)
              } else {
                await testNavigation(browser, path, assertLogs)
              }
            })
          }

          if (runCacheLifetimes) {
            test('cached data + short-lived cached data', async ({ browser }) => {
              const path = '/short-lived-cache'

              const assertLogs = async () => {
                const logs = await browserLogs(browser)
                assertLog(logs, 'after cache read - layout', 'Prerender')
                assertLog(logs, 'after cache read - page', 'Prerender')

                // Short lived caches are dynamic holes in static prerenders,
                // so they shouldn't resolve in the static stage.
                assertLog(logs, 'after short-lived cache read - page', 'Prefetch')
                assertLog(logs, 'after short-lived cache read - layout', 'Prefetch')

                assertLog(logs, 'after uncached fetch - layout', 'Server')
                assertLog(logs, 'after uncached fetch - page', 'Server')
              }

              if (isInitialLoad) {
                await testInitialLoad(browser, path, assertLogs)
              } else {
                await testNavigation(browser, path, assertLogs)
              }
            })

            test('cached data + short-stale cached data', async ({ browser }) => {
              const path = '/short-stale-cache'

              // A short stale time excludes the entry from both the runtime prefetch
              // shell and the static shell.

              const assertLogs = async () => {
                const logs = await browserLogs(browser)
                assertLog(logs, 'after cache read - layout', 'Prerender')
                assertLog(logs, 'after cache read - page', 'Prerender')

                assertLog(logs, 'after short-stale cache read - page', 'Server')
                assertLog(logs, 'after short-stale cache read - layout', 'Server')

                assertLog(logs, 'after uncached fetch - layout', 'Server')
                assertLog(logs, 'after uncached fetch - page', 'Server')
              }

              if (isInitialLoad) {
                await testInitialLoad(browser, path, assertLogs)
              } else {
                await testNavigation(browser, path, assertLogs)
              }
            })
          }

          if (runCacheReads) {
            test('cache reads that reveal more components with more caches', async ({
              browser,
            }) => {
              const path = '/successive-caches'

              const assertLogs = async () => {
                const logs = await browserLogs(browser)
                // No matter how deeply we nest the component tree,
                // if all the IO is cached, it should be labeled as Prerender.
                assertLog(logs, 'after cache 1', 'Prerender')
                assertLog(logs, 'after cache 2', 'Prerender')
                assertLog(logs, 'after caches 1 and 2', 'Prerender')
                assertLog(logs, 'after cache 3', 'Prerender')
              }

              if (isInitialLoad) {
                await testInitialLoad(browser, path, assertLogs)
              } else {
                await testNavigation(browser, path, assertLogs)
              }
            })
          }
        })
      }

      if (testGroups.includes('request-apis')) {
        test('request APIs resolve in the correct phase', async ({ browser }) => {
          const path = '/apis/123'

          const assertLogs = async () => {
            const logs = await browserLogs(browser)
            assertLog(logs, 'after cache read - page', 'Prerender')

            // TODO: we should only label this as "Prefetch" if there's a prefetch config.
            assertLog(logs, `after cookies`, 'Prefetch')
            assertLog(logs, `after headers`, 'Prefetch')
            // This route has no `generateStaticParams`, so its param stays
            // runtime-only.
            assertLog(logs, `after params`, 'Prefetch')
            assertLog(logs, `after searchParams`, 'Prefetch')

            assertLog(
              logs,
              `after prefetch`,
              // Same as navigation() below: static prerender timing on initial
              // load, app-shell timing for a client nav when there's a runtime
              // prefetch.
              isInitialLoad
                ? 'Prerender'
                : partialPrefetching || hasRuntimePrefetch
                  ? 'Prefetch'
                  : 'Prerender'
            )

            assertLog(
              logs,
              `after navigation`,
              // For initial load, navigation() follows static prerender timing.
              // For client nav, it follows app-shell timing if `partialPrefetching` is on,
              // and static timing otherwise.
              isInitialLoad
                ? 'Prerender'
                : partialPrefetching || hasRuntimePrefetch
                  ? 'Prefetch'
                  : 'Prerender'
            )

            assertLog(logs, 'after connection', 'Server')
          }

          if (isInitialLoad) {
            await testInitialLoad(browser, path, assertLogs)
          } else {
            await testNavigation(browser, path, assertLogs)
          }
        })
      }

      const runGeneratedParams = testGroups.includes('generated-params')
      const runPartialParams = testGroups.includes('partial-params')
      if (runGeneratedParams || runPartialParams) {
        test.describe('mixed static and fallback params resolve in the correct phase', () => {
          if (runGeneratedParams) {
            test('generated lang and novel id', async ({ browser }) => {
              const path = '/mixed/en/123'

              const assertLogs = async () => {
                const logs = await browserLogs(browser)
                // The generators produce { lang: 'en', id: 'x' }. The optional
                // /mixed/en/[id] shell can complete the novel id statically.
                // `STATIC_LINK_DATA` accounts for App Shell deferral on navigation.
                assertLog(logs, 'after params - lang', STATIC_LINK_DATA)
                assertLog(logs, 'after params - id', STATIC_LINK_DATA)
              }

              if (isInitialLoad) {
                await testInitialLoad(browser, path, assertLogs)
              } else {
                await testNavigation(browser, path, assertLogs)
              }
            })

            test('novel lang and id', async ({ browser }) => {
              const path = '/mixed/fr/123'

              const assertLogs = async () => {
                const logs = await browserLogs(browser)
                // Both params have generators. The optional /mixed/[lang]/[id]
                // shell can complete both novel values statically.
                assertLog(logs, 'after params - lang', STATIC_LINK_DATA)
                assertLog(logs, 'after params - id', STATIC_LINK_DATA)
              }

              if (isInitialLoad) {
                await testInitialLoad(browser, path, assertLogs)
              } else {
                await testNavigation(browser, path, assertLogs)
              }
            })

            test('fully generated params', async ({ browser }) => {
              const path = '/mixed/en/x'

              const assertLogs = async () => {
                const logs = await browserLogs(browser)
                // This URL matches the concrete generated route. Neither param
                // needs completion or fallback staging.
                assertLog(logs, 'after params - lang', STATIC_LINK_DATA)
                assertLog(logs, 'after params - id', STATIC_LINK_DATA)
              }

              if (isInitialLoad) {
                await testInitialLoad(browser, path, assertLogs)
              } else {
                await testNavigation(browser, path, assertLogs)
              }
            })
          }

          if (runPartialParams) {
            // Only lang has a generator, so id stays runtime-only.
            // - en selects the required /partial/en/[id] shell.
            // - fr completes lang from the optional /partial/[lang]/[id] shell.
            test.each(['en', 'fr'])(
              'partial generation with lang %s',
              async (lang, { browser }) => {
                const path = `/partial/${lang}/123`

                const assertLogs = async () => {
                  const logs = await browserLogs(browser)
                  assertLog(logs, 'after params - lang', STATIC_LINK_DATA)
                  assertLog(logs, 'after cache read - layout', STATIC_LINK_DATA)
                  assertLog(logs, 'after params - id', RUNTIME_LINK_DATA)
                  assertLog(logs, 'after cache read - page', RUNTIME_LINK_DATA)
                }

                if (isInitialLoad) {
                  await testInitialLoad(browser, path, assertLogs)
                } else {
                  await testNavigation(browser, path, assertLogs)
                }
              }
            )
          }
        })
      }

      if (testGroups.includes('sync-io')) {
        test('sync IO in the static phase', async ({ browser }) => {
          const path = '/sync-io/static'

          const assertLogs = async () => {
            const logs = await browserLogs(browser)

            assertLog(logs, 'after first cache', 'Prerender')
            // sync IO in the static stage errors and advances to Server.
            assertLog(logs, 'after sync io', 'Server')
            assertLog(logs, 'after cache read - page', 'Server')
          }

          if (isInitialLoad) {
            await testInitialLoad(browser, path, assertLogs)
          } else {
            await testNavigation(browser, path, assertLogs)
          }
        })

        test('sync IO in the runtime phase', async ({ browser }) => {
          const path = '/sync-io/runtime'

          const assertLogs = async () => {
            const logs = await browserLogs(browser)

            assertLog(logs, 'after first cache', 'Prerender')
            assertLog(logs, 'after cookies', 'Prefetch')
            if (hasRuntimePrefetch || partialPrefetching) {
              // in partialPrefetching (via per-segment config or global flag),
              // sync IO in the runtime stage errors and advances to Server.
              assertLog(logs, 'after sync io', 'Server')
              assertLog(logs, 'after cache read - page', 'Server')
            } else {
              // if runtime prefetching is not on, sync IO in the runtime stage
              // does nothing.
              assertLog(logs, 'after sync io', 'Prefetch')
              assertLog(logs, 'after cache read - page', 'Prefetch')
            }
          }

          if (isInitialLoad) {
            await testInitialLoad(browser, path, assertLogs)
          } else {
            await testNavigation(browser, path, assertLogs)
          }
        })
      }
    })
  })
}
