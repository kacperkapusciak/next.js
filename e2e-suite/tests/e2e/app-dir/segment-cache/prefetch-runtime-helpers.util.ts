// Ported from test/e2e/app-dir/segment-cache/prefetch-runtime-helpers.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'
import { createRouterAct } from '../../../../support/router-act.ts'
import { expectText, expectTextToContain, readText } from './element-text.util.ts'

const { UNEXPECTED_CACHE_MISS_MESSAGE } = await loadRepoHelper<
  typeof import('../../../../../packages/next/src/server/use-cache/use-cache-errors.ts')
>('packages/next/src/server/use-cache/use-cache-errors.ts')

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

export function setupRuntimePrefetch(source: string) {
  const next = createNextApp({ source })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let currentCliOutputIndex = 0
  test.beforeEach(async () => {
    await resetCliOutput()
  })

  const getCliOutput = async () => {
    const cliOutput = await next.get<string>('cliOutput')
    if (cliOutput.length < currentCliOutputIndex) {
      // cliOutput shrank since we started the test, so something (like a `sandbox`) reset the logs
      currentCliOutputIndex = 0
    }
    return cliOutput.slice(currentCliOutputIndex)
  }

  const resetCliOutput = async () => {
    currentCliOutputIndex = (await next.get<string>('cliOutput')).length
  }

  // We never expect to see this logged here.
  test.afterEach(async () => {
    if ((await getCliOutput()).includes(UNEXPECTED_CACHE_MISS_MESSAGE)) {
      throw new Error(`A test unexpectedly logged "${UNEXPECTED_CACHE_MISS_MESSAGE}"`)
    }
  })

  return { next, getCliOutput }
}

export function registerCacheAndErrorTests({
  next,
  getCliOutput,
}: ReturnType<typeof setupRuntimePrefetch>) {
  test.describe('should not cache runtime prefetch responses in the browser cache or server-side', () => {
    // This is a bit difficult to test, but we can request the same thing repeatedly and expect different results.

    for (const { description, prefix } of [
      { description: 'in a page', prefix: 'in-page' },
      { description: 'in a private cache', prefix: 'in-private-cache' },
    ]) {
      test(`different cookies should return different prefetch results - ${description}`, async ({
        browser,
      }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        await browser.setCookies([{ url: next.url, name: 'testCookie', value: 'initialValue' }])

        // Reveal the link.
        // We won't actually perform a runtime prefetch, because the request is
        // satisfied by the app shell.

        await act(async () => {
          const linkToggle = browser.locator(`input[data-link-accordion="/${prefix}/cookies-only"]`)
          await linkToggle.waitFor({ timeout: 5_000 })
          await linkToggle.click()
        }, [
          // Should allow reading cookies
          {
            includes: 'Cookie: initialValue',
            kind: 'runtime',
          },
        ])

        // Reload the page with a new cookie value
        await browser.setCookies([{ url: next.url, name: 'testCookie', value: 'updatedValue' }])
        await browser.reload()

        // Reveal the link to trigger a runtime prefetch for the updated cookie value.
        await act(async () => {
          const linkToggle = browser.locator(`input[data-link-accordion="/${prefix}/cookies-only"]`)
          await linkToggle.waitFor({ timeout: 5_000 })
          await linkToggle.click()
        }, [
          // The response shouldn't be cached in the browser or on the server.
          // If it was, we'd get a stale value here.
          {
            includes: 'Cookie: updatedValue',
          },
        ])
      })
    }

    test('private caches should return new results on each request', async ({ browser }) => {
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      // Reveal the link to trigger the first runtime prefetch
      await act(async () => {
        const linkToggle = browser.locator(
          `input[data-link-accordion="/in-private-cache/date-now"]`
        )
        await linkToggle.waitFor({ timeout: 5_000 })
        await linkToggle.click()
      }, [
        // The timestamp value is in a private cache, so it should be included
        // Shell
        {
          includes: 'Timestamp: ',
          kind: 'runtime',
        },
        // Prefetch
        {
          includes: 'Timestamp (in prefetch): ',
          kind: 'runtime',
        },
      ])

      // Navigate to the page to reveal the runtime-prefetched content, and save the timestamp value it had
      let firstTimestampValue!: string
      await act(async () => {
        await act(
          async () => {
            await browser.locator(`a[href="/in-private-cache/date-now"]`).click()
          },
          // Temporarily block the navigation request.
          // The prefetched parts of the tree should be visible before it finishes.
          'block'
        )
        firstTimestampValue = await readText(browser, '#timestamp')
      })

      // Go back to the initial page and reload it to clear the client router cache
      await browser.back()
      await browser.reload()

      // Reveal the link to trigger the second runtime prefetch
      await act(async () => {
        const linkToggle = browser.locator(
          `input[data-link-accordion="/in-private-cache/date-now"]`
        )
        await linkToggle.waitFor({ timeout: 5_000 })
        await linkToggle.click()
      }, [
        // The timestamp value is in a private cache, so it should be included
        // Shell
        {
          includes: 'Timestamp: ',
          kind: 'runtime',
        },
        // Prefetch
        {
          includes: 'Timestamp (in prefetch): ',
          kind: 'runtime',
        },
      ])

      // Navigate to the page to reveal the runtime-prefetched content, and save the timestamp value it had
      let secondTimestampValue!: string
      await act(async () => {
        await act(
          async () => {
            await browser.locator(`a[href="/in-private-cache/date-now"]`).click()
          },
          // Temporarily block the navigation request.
          // The prefetched parts of the tree should be visible before it finishes.
          'block'
        )
        secondTimestampValue = await readText(browser, '#timestamp')
      })

      // If the runtime prefetch response wasn't cached, the responses should be different
      expect(firstTimestampValue).not.toEqual(secondTimestampValue)
    })
  })

  test('can completely prefetch a page that is fully static', async ({ browser }) => {
    let page!: LivePage
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
      },
    })

    const act = createRouterAct(page, { includeAppShellRequests: true })

    // Reveal the link to trigger a runtime prefetch for the page
    await act(async () => {
      const linkToggle = browser.locator(`input[data-link-accordion="/fully-static"]`)
      await linkToggle.waitFor({ timeout: 5_000 })
      await linkToggle.click()
    }, [
      {
        includes: 'Hello from a fully static page!',
      },
    ])

    // Navigate to the page.
    await act(
      async () => {
        await browser.locator(`a[href="/fully-static"]`).click()
      },
      // The page doesn't use any IO, so we prefetched it completely, and shouldn't issue any more requests.
      'no-requests'
    )
    await expectText(browser, 'p#intro', 'Hello from a fully static page!')
  })

  test.describe('excluded caches', () => {
    for (const { description, path, staticContent } of [
      {
        // If a cache has an expiration time under 5min
        // (MIN_PRERENDERABLE_EXPIRE), we omit it from static prerenders.
        // However, it should still be included in a runtime prefetch if its
        // stale time is >=30s. (MIN_PREFETCHABLE_STALE)
        description: 'includes short-lived public caches with a prefetchable staleTime',
        staticContent: 'This page uses a short-lived public cache',
        path: '/caches/public-short-expire-prefetchable-stale',
      },
      {
        // If a cache has an expiration time under 5min
        // (MIN_PRERENDERABLE_EXPIRE), we omit it from static prerenders.
        // However, it should still be included in a runtime prefetch if its
        // stale time is >=30s. (MIN_PREFETCHABLE_STALE) `cacheLife("seconds")`
        // is deliberately set to have a stale time of 30s to stay above this
        // treshold.
        description: 'includes public caches with cacheLife("seconds")',
        staticContent: 'This page uses a short-lived public cache',
        path: '/caches/public-seconds',
      },
      {
        // A Private cache will always be omitted from static prerenders.
        // However, it should still be included in a runtime prefetch if its
        // stale time is >=30s. (MIN_PREFETCHABLE_STALE) `cacheLife("seconds")`
        // is deliberately set to have a stale time of 30s to stay above this
        // treshold.
        description: 'includes private caches with cacheLife("seconds")',
        staticContent: 'This page uses a short-lived private cache',
        path: '/caches/private-seconds',
      },
    ]) {
      test(description, async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        const DYNAMICALLY_PREFETCHABLE_CONTENT = 'Short-lived cached content'

        // Reveal the link to trigger a runtime prefetch
        await act(async () => {
          const linkToggle = browser.locator(`input[data-link-accordion="${path}"]`)
          await linkToggle.waitFor({ timeout: 5_000 })
          await linkToggle.click()
        }, [
          {
            includes: staticContent,
            kind: 'runtime',
          },
          // Should include the short-lived cache
          {
            includes: DYNAMICALLY_PREFETCHABLE_CONTENT,
            kind: 'runtime',
          },
        ])

        // Navigate to the page. We didn't include any uncached IO, so the page is fully prefetched,
        // and this shouldn't issue any more requests
        await act(async () => {
          await browser.locator(`a[href="${path}"]`).click()
        }, 'no-requests')

        await expectTextToContain(browser, 'main', DYNAMICALLY_PREFETCHABLE_CONTENT)
      })
    }

    for (const { description, path, staticContent } of [
      {
        description: 'includes public caches whose staleTime was too short to include in a shell',
        staticContent: 'This page uses a public cache',
        path: '/caches/public-non-shell-stale',
      },
      {
        description: 'includes private caches whose staleTime was too short to include in a shell',
        staticContent: 'This page uses a private cache',
        path: '/caches/private-non-shell-stale',
      },
    ]) {
      test(description, async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })
        // Reveal the link to trigger a runtime prefetch.
        await act(async () => {
          await browser.locator(`input[data-link-accordion="${path}"]`).click()
        }, [
          // Shell request
          {
            includes: staticContent,
            kind: 'runtime',
          },
          // Prefetch request
          // (the shell was not complete, because the cache was excluded from it)
          {
            includes: 'Non-shell cached content',
            kind: 'runtime',
          },
        ])

        // The cache should be displayed while navigating and after.
        await act(
          async () => {
            await browser.locator(`a[href="${path}"]`).click()
            await expectText(browser, '#cached-value', 'Non-shell cached content')
          },
          // The prefetch was complete.
          'no-requests'
        )
        await expectText(browser, '#cached-value', 'Non-shell cached content')
      })
    }

    test('omits short-lived public caches with a non-prefetchable staleTime', async ({
      browser,
    }) => {
      // If a cache has a stale time below 30s (MIN_PREFETCHABLE_STALE), we
      // should omit it from runtime prefetches.

      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      const STATIC_CONTENT = 'This page uses a short-lived public cache'
      const DYNAMIC_CONTENT = 'Short-lived cached content'

      // Reveal the link to trigger a runtime prefetch.
      await act(async () => {
        const linkToggle = browser.locator(
          `input[data-link-accordion="/caches/public-short-expire-non-prefetchable-stale"]`
        )
        await linkToggle.waitFor({ timeout: 5_000 })
        await linkToggle.click()
      }, [
        // Shell
        {
          includes: STATIC_CONTENT,
          kind: 'runtime',
        },
        // Prefetch
        {
          includes: STATIC_CONTENT,
          kind: 'runtime',
        },
        // Should not include the short-lived cache
        // (We set the `stale` value to be under 30s, so it will be excluded from runtime prerenders)
        {
          includes: DYNAMIC_CONTENT,
          block: 'reject',
        },
      ])

      // Navigate to the page
      await act(async () => {
        await act(
          async () => {
            await browser
              .locator(`a[href="/caches/public-short-expire-non-prefetchable-stale"]`)
              .click()
          },
          {
            // Temporarily block the navigation request.
            // The prefetched parts of the tree should be visible before it finishes.
            includes: DYNAMIC_CONTENT,
            block: true,
          }
        )
        await expectTextToContain(browser, '#intro', STATIC_CONTENT)
      })

      // After navigating, we should see both the parts that we prefetched and the short lived cache.
      await expectTextToContain(browser, '#intro', STATIC_CONTENT)
      await expectText(browser, '#cached-value', /\d+/)
    })

    test('omits private caches with a non-prefetchable staleTime', async ({ browser }) => {
      // If a cache has a stale time below 30s (MIN_PREFETCHABLE_STALE), we
      // should omit it from runtime prefetches.

      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      const STATIC_CONTENT = 'This page uses a short-lived private cache'
      const DYNAMIC_CONTENT = 'Short-lived cached content'

      // Reveal the link to trigger a runtime prefetch
      await act(async () => {
        const linkToggle = browser.locator(
          `input[data-link-accordion="/caches/private-non-prefetchable-stale"]`
        )
        await linkToggle.waitFor({ timeout: 5_000 })
        await linkToggle.click()
      }, [
        // Shell
        {
          includes: STATIC_CONTENT,
          kind: 'runtime',
        },
        // Prefetch
        {
          includes: STATIC_CONTENT,
          kind: 'runtime',
        },
        // Should not prefetch the short-lived cache
        // (We set the `stale` value to be under 30s, so it will be excluded from runtime prefetches)
        {
          includes: DYNAMIC_CONTENT,
          block: 'reject',
        },
      ])

      // Navigate to the page
      await act(async () => {
        await act(
          async () => {
            await browser.locator(`a[href="/caches/private-non-prefetchable-stale"]`).click()
          },
          {
            // Temporarily block the navigation request.
            // The runtime-prefetched parts of the tree should be visible before it finishes.
            includes: DYNAMIC_CONTENT,
            block: true,
          }
        )
        await expectTextToContain(browser, '#intro', STATIC_CONTENT)
      })

      // After navigating, we should see both the parts that we prefetched and dynamic content.
      await expectTextToContain(browser, '#intro', STATIC_CONTENT)
      const cachedValue1 = await readText(browser, '#cached-value')
      expect(cachedValue1).toMatch(/\d+/)

      // Try navigating again. The cache is private, so we should see a different timestamp
      await browser.back()

      // Hover the link again. The prefetch should be cached, so we shouldn't see any requests
      await act(async () => {
        const linkToggle = browser.locator(
          `input[data-link-accordion="/caches/private-non-prefetchable-stale"]`
        )
        await linkToggle.waitFor({ timeout: 5_000 })
        await linkToggle.hover()
      }, 'no-requests')

      // Navigate to the page again
      await act(async () => {
        await act(
          async () => {
            await browser.locator(`a[href="/caches/private-non-prefetchable-stale"]`).click()
          },
          {
            // Temporarily block the navigation request.
            // The runtime-prefetched parts of the tree should be visible before it finishes.
            includes: 'Short-lived cached content',
            block: true,
          }
        )
        await expectTextToContain(browser, '#intro', STATIC_CONTENT)
      })

      // After navigating, we should see both the parts that we prefetched and dynamic content.
      // The private cache was omitted from the runtime prefetch, so we didn't cache it in the router,
      // and it was not cached server-side either, so we should get a different value than the previous request.
      const cachedValue2 = await readText(browser, '#cached-value')
      expect(cachedValue2).toMatch(/\d+/)

      expect(cachedValue1).not.toEqual(cachedValue2)
    })
  })

  test.describe('cache values are consistent across HTML shell and runtime requests', () => {
    const href = '/cache-from-rdc'
    const htmlId = 'cached-data'

    const getCacheValueFromInitialHTML = async (): Promise<string> => {
      const $ = cheerio.load(await (await fetch(next.url + href)).text())
      const text = $(`#${htmlId}`).text()
      if (!text) {
        throw new Error('Cached value not found in HTML')
      }
      return text
    }

    test('runtime shell', async ({ browser }) => {
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      const cacheValueFromHTMLShell = await getCacheValueFromInitialHTML()

      // Reveal the link to trigger a runtime prefetch for the page
      await act(async () => {
        const linkToggle = browser.locator(
          `input[data-prefetch="auto"][data-link-accordion="${href}"]`
        )
        await linkToggle.waitFor({ timeout: 5_000 })
        await linkToggle.click()
      }, [
        {
          includes: 'Cookie data',
          kind: 'runtime',
        },
      ])

      // Navigate to the page.
      await act(async () => {
        await browser.locator(`a[href="${href}"]`).click()

        // The runtime shell should contain the same cache value as the HTML.
        await expectText(browser, `#${htmlId}`, cacheValueFromHTMLShell)
      }, [{ includes: 'Dynamic data' }])

      // The navigation response should also contain the same cache value.
      await expectText(browser, `#${htmlId}`, cacheValueFromHTMLShell)
    })

    test('runtime prefetch', async ({ browser }) => {
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      const cacheValueFromHTMLShell = await getCacheValueFromInitialHTML()

      // Reveal the link to trigger a runtime prefetch for the page
      await act(async () => {
        const linkToggle = browser.locator(
          `input[data-prefetch="true"][data-link-accordion="${href}"]`
        )
        await linkToggle.waitFor({ timeout: 5_000 })
        await linkToggle.click()
      }, [
        // Shell
        {
          includes: 'Cookie data',
          kind: 'runtime',
        },
        // Prefetch
        {
          includes: 'Search params data',
          kind: 'runtime',
        },
      ])

      // Navigate to the page.
      await act(async () => {
        await browser.locator(`a[href="${href}"]`).click()

        // The runtime prefetch should contain the same cache value as the HTML.
        await expectText(browser, `#${htmlId}`, cacheValueFromHTMLShell)
      }, [{ includes: 'Dynamic data' }])

      // The navigation response should also contain the same cache value.
      await expectText(browser, `#${htmlId}`, cacheValueFromHTMLShell)
    })
  })

  test.describe('errors', () => {
    for (const { description, path, route } of [
      {
        description: 'when sync IO is used after awaiting cookies()',
        path: '/errors/sync-io-after-runtime-api/cookies',
        route: '/errors/sync-io-after-runtime-api/cookies',
      },
      {
        description: 'when sync IO is used after awaiting headers()',
        path: '/errors/sync-io-after-runtime-api/headers',
        route: '/errors/sync-io-after-runtime-api/headers',
      },
      {
        description: 'when sync IO is used after awaiting dynamic params',
        path: '/errors/sync-io-after-runtime-api/dynamic-params/123',
        route: '/errors/sync-io-after-runtime-api/dynamic-params/[id]',
      },
      {
        description: 'when sync IO is used after awaiting searchParams',
        path: '/errors/sync-io-after-runtime-api/search-params?foo=bar',
        route: '/errors/sync-io-after-runtime-api/search-params',
      },
      {
        description: 'when sync IO is used after awaiting a private cache',
        path: '/errors/sync-io-after-runtime-api/private-cache',
        route: '/errors/sync-io-after-runtime-api/private-cache',
      },
      {
        description: 'when sync IO is used after awaiting a quickly-expiring public cache',
        path: '/errors/sync-io-after-runtime-api/quickly-expiring-public-cache',
        route: '/errors/sync-io-after-runtime-api/quickly-expiring-public-cache',
      },
    ]) {
      test(`aborts the prerender without logging an error ${description}`, async ({ browser }) => {
        // In a runtime prefetch, we might encounter sync IO usages that weren't caught during build,
        // because they were hidden behind e.g. a cookies() call.
        // We currently have no way to catch these statically.
        // In that case, we should abort the prerender, but still return partial content.

        // TODO: this doesn't work as well as it could, see comment before the navigation

        let page!: LivePage
        await openPage(browser, next, '/errors', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        const STATIC_CONTENT = 'This page performs sync IO after'

        // Reveal the link to trigger a runtime prefetch
        await act(async () => {
          const linkToggle = browser.locator(`input[data-link-accordion="${path}"]`)
          await linkToggle.waitFor({ timeout: 5_000 })
          await linkToggle.click()
        }, [
          // App shell
          {
            includes: STATIC_CONTENT,
            kind: 'runtime',
          },
          // Prefetch
          {
            includes: STATIC_CONTENT,
            kind: 'runtime',
          },
          // Should abort the render when sync IO is encountered,
          // so this should never be included
          {
            includes: 'Timestamp',
            block: 'reject',
          },
        ])

        const syncIOErrorText = `Route "${route}": Next.js encountered the unstable value \`Date.now()\` while prerendering`
        if (!isNextDeploy) {
          expect(await getCliOutput()).toContain(syncIOErrorText)
        }

        // Navigate to the page
        await act(async () => {
          await act(
            async () => {
              await browser.locator(`a[href="${path}"]`).click()
            },
            {
              // Temporarily block the navigation request.
              includes: 'Timestamp',
              block: true,
            }
          )
          // We aborted the render because of sync IO, so we won't display the timestamp,
          // but due to the way we sequence tasks, we should've at least finished rendering the static parts.
          expect(await browser.locator('#timestamp').count()).toBe(0)
          await expectTextToContain(browser, '#intro', STATIC_CONTENT)
        })

        // After navigating, we should see the sync IO result that we omitted from the prefetch.
        await expectTextToContain(browser, '#intro', STATIC_CONTENT)
        await expectText(browser, '#timestamp', /Timestamp: \d+/)
      })
    }

    test('should trigger error boundaries for errors that occurred in runtime-prefetched content', async ({
      browser,
    }) => {
      // A thrown error in the prerender should not stop us from sending a prefetch response.
      // This should work without any extra effort, but I'm adding a test for it as a sanity check.

      let page!: LivePage
      await openPage(browser, next, '/errors', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      const STATIC_CONTENT = 'This page errors after a cookies call'

      // Reveal the link.
      // We won't actually perform a runtime prefetch, because the request is
      // satisfied by the app shell.
      await act(async () => {
        const linkToggle = browser.locator(
          `input[data-link-accordion="/errors/error-after-cookies"]`
        )
        await linkToggle.waitFor({ timeout: 5_000 })
        await linkToggle.click()
      }, [
        // Should include the shell
        {
          includes: STATIC_CONTENT,
          kind: 'runtime',
        },
      ])

      if (!isNextDeploy) {
        expect(await getCliOutput()).toContain('Error: Kaboom')
      }

      // Navigate to the page. We already have the page cached.
      // Even though the render errored, we shouldn't fetch it again.
      await act(async () => {
        await browser.locator(`a[href="/errors/error-after-cookies"]`).click()
      }, 'no-requests')

      // After navigating, we should see the sync IO result that we omitted from the prefetch.
      await expectTextToContain(browser, '#intro', STATIC_CONTENT)
      await expectTextToContain(
        browser,
        '#error-boundary',
        'Error boundary: Minified React error #441;'
      )
    })
  })
}
