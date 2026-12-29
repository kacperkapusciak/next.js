// Ported from test/e2e/app-dir/app-prefetch/prefetching.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { NEXT_RSC_UNION_QUERY } from 'next/dist/client/components/app-router-headers.js'
import { computeCacheBustingSearchParam } from 'next/dist/shared/lib/router/utils/cache-busting-search-param.js'
import { livePage, waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { overlayBrowser } from '../../../../support/overlay.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'
import { click, createTimeController, readText, waitForElement } from './app-prefetch.util.ts'

async function expectSearchParams(browser: Browser, expected: RegExp) {
  const data = await waitForElement(browser, '#search-params-data', 5_000)
  await expect(data).toHaveText(expected, { timeout: 3_000 })
}

test.describe('app dir - prefetching', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-prefetch/prefetching.test.ts',
    setup: {
      files: {
        app: fileRef('app'),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // TODO: re-enable for dev after https://vercel.slack.com/archives/C035J346QQL/p1663822388387959 is resolved (Sep 22nd 2022)
  if (isNextDev) {
    test('should skip next dev for now', () => {})
    return
  }

  test('NEXT_RSC_UNION_QUERY query name is _rsc', async () => {
    expect(NEXT_RSC_UNION_QUERY).toBe('_rsc')
  })

  test('should show layout eagerly when prefetched with loading one level down', async ({
    browser,
  }) => {
    let act!: RouterAct
    const timeController = createTimeController()
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    await timeController.install(overlayBrowser(browser))

    // Reveal the dashboard accordion and wait for prefetch to complete
    const dashboardLink = await act(
      async () => {
        const reveal = await waitForElement(browser, '#accordion-to-dashboard', 5_000)
        await reveal.click()
        await waitForElement(browser, '#to-dashboard')
        return await waitForElement(browser, '#to-dashboard', 5_000)
      },
      { includes: '[dashboard-prefetch-sentinel]' }
    )

    const before = Date.now()
    await dashboardLink.click()
    await waitForElement(browser, '#dashboard-layout')
    const after = Date.now()
    const timeToComplete = after - before

    expect(timeToComplete).toBeLessThan(1000)

    expect(await readText(browser, '#dashboard-layout')).toBe('Dashboard Hello World')

    await waitForElement(browser, '#dashboard-page')

    expect(await readText(browser, '#dashboard-page', 10_000)).toBe(
      'Welcome to the dashboard [dashboard-prefetch-sentinel]'
    )
  })

  test('should not have prefetch error for static path', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })
    await act(async () => {
      await browser.evaluate('window.next.router.prefetch("/dashboard/123")')
    })
    // Navigating after prefetch may be served entirely from the client prefetch
    // cache (zero network requests), so wait for the destination page DOM
    // rather than requiring a network request via bare act().
    await browser.evaluate('window.next.router.push("/dashboard/123")')
    await waitForElement(browser, 'a[href="/dashboard/456"]')
    const cliOutput = await next.get<string>('cliOutput')
    expect(cliOutput).not.toContain('ReferenceError')
    expect(cliOutput).not.toContain('is not defined')
  })

  test('should not have prefetch error when reloading before prefetch request is finished', async ({
    browser,
  }) => {
    await openPage(browser, next, '/', { recordLogs: true })
    await browser.evaluate('window.next.router.prefetch("/dashboard/123")')
    await browser.reload()
    const logs = await browserLogs(browser)

    expect(logs).not.toContain(
      expect.objectContaining({
        message: expect.stringContaining('Failed to fetch RSC payload'),
      })
    )
  })

  // Requires headed mode, as bfcache is not available in headless mode.
  test(
    'should not suppress prefetches after navigating back',
    { skip: process.env.HEADLESS ? 'requires headed mode' : false },
    async ({ browser }) => {
      await openPage(browser, next, '/')

      // Trigger a hard navigation.
      await click(browser, '#to-static-page-hard')

      // Go back, utilizing the bfcache.
      await click(browser, '#go-back')

      let requests: string[] = []
      livePage().on('request', (req) => {
        requests.push(new URL(req.url()).pathname)
      })

      await browser.evaluate('window.next.router.prefetch("/dashboard/123")')
      await waitForIdleNetwork()

      expect(requests).toContain('/dashboard/123')
    }
  )

  test('should not fetch again when a static page was prefetched', async ({ browser }) => {
    let act!: RouterAct
    const timeController = createTimeController()
    await openPage(browser, next, '/404', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    await browser.evaluate('location.href = "/"')
    await waitForElement(browser, '#accordion-to-static-page')
    await livePage().waitForLoadState()
    await timeController.install(overlayBrowser(browser))

    // Reveal the static-page accordion to trigger prefetch
    await act(
      async () => {
        const reveal = await waitForElement(browser, '#accordion-to-static-page', 5_000)
        await reveal.click()
        await waitForElement(browser, '#to-static-page')
      },
      { includes: 'Static Page [prefetch-sentinel]' }
    )

    // Navigate to static page using cached prefetch
    await act(async () => {
      await click(browser, '#to-static-page')
      await waitForElement(browser, '#static-page')
    }, 'no-requests')

    // Return to the home page - reveal accordion and navigate
    const reveal = await waitForElement(browser, '#accordion-to-home', 5_000)
    await reveal.click()
    const homeLink = await waitForElement(browser, '#to-home')

    await homeLink.click()
    await waitForElement(browser, '#accordion-to-static-page')

    // Reveal the static-page accordion again - should not trigger new prefetch (cache still fresh)
    await click(browser, '#accordion-to-static-page')
    await waitForElement(browser, '#to-static-page')

    // Navigate to the static page again using cached data
    await act(async () => {
      await click(browser, '#to-static-page')
      await waitForElement(browser, '#static-page')
    }, 'no-requests')
  })

  test('should not prefetch for a bot user agent', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/404', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })
    await browser.evaluate(
      `location.href = "/?useragent=${encodeURIComponent(
        'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/W.X.Y.Z Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'
      )}"`
    )

    await act(async () => {
      // Reveal the static-page accordion
      await waitForElement(browser, '#accordion-to-static-page', 5_000)
      await livePage().waitForLoadState()
      await click(browser, '#accordion-to-static-page')
      await waitForElement(browser, '#to-static-page')

      // Hover over the link - bot agents should not trigger prefetch
      await (await waitForElement(browser, '#to-static-page', 5_000)).hover()
    }, 'no-requests')
  })

  test('should navigate when prefetch is false', async ({ browser }) => {
    await openPage(browser, next, '/prefetch-false/initial')
    await click(browser, '#to-prefetch-false-result')
    await waitForElement(browser, '#prefetch-false-page-result')

    expect(await readText(browser, '#prefetch-false-page-result')).toBe('Result page')
  })

  test('should not need to prefetch the layout if the prefetch is initiated at the same segment', async () => {
    const stateTree = encodeURIComponent(
      JSON.stringify([
        '',
        {
          children: [
            'prefetch-auto',
            {
              children: [['slug', 'justputit', 'd', null], { children: ['__PAGE__', {}] }],
            },
          ],
        },
        null,
        null,
        16, // PrefetchHint.IsRootLayout
      ])
    )
    const headers = {
      rsc: '1',
      'next-router-prefetch': '1',
      'next-router-state-tree': stateTree,
      'next-url': '/prefetch-auto/justputit',
    } as const
    const cacheBustingParam = await computeCacheBustingSearchParam(
      headers['next-router-prefetch'],
      undefined,
      headers['next-router-state-tree'],
      headers['next-url']
    )
    const response = await fetch(`${next.url}/prefetch-auto/justputit?_rsc=${cacheBustingParam}`, {
      headers,
    })

    const prefetchResponse = await response.text()
    expect(prefetchResponse).not.toContain('Page Data!')
    expect(prefetchResponse).not.toContain('Layout Data!')
    expect(prefetchResponse).not.toContain('Loading Prefetch Auto')
  })

  test('should only prefetch the loading state and not the component tree when prefetching at the same segment', async () => {
    const stateTree = encodeURIComponent(
      JSON.stringify([
        '',
        {
          children: [
            'prefetch-auto',
            {
              children: [['slug', 'vercel', 'd', null], { children: ['__PAGE__', {}] }],
            },
          ],
        },
        null,
        null,
        16, // PrefetchHint.IsRootLayout
      ])
    )

    const headers = {
      rsc: '1',
      'next-router-prefetch': '1',
      'next-router-state-tree': stateTree,
      'next-url': '/prefetch-auto/vercel',
    }

    const url = new URL('/prefetch-auto/justputit', 'http://localhost')
    const cacheBustingParam = await computeCacheBustingSearchParam(
      headers['next-router-prefetch'] ? '1' : '0',
      undefined,
      headers['next-router-state-tree'],
      headers['next-url']
    )
    if (cacheBustingParam) {
      url.searchParams.set('_rsc', cacheBustingParam)
    }

    const response = await fetch(next.url + url.pathname + url.search, { headers })

    const prefetchResponse = await response.text()
    expect(prefetchResponse).not.toContain('Page Data!')
    expect(prefetchResponse).toContain('Loading Prefetch Auto')
  })

  test('should not re-render error component when triggering a prefetch action', async ({
    browser,
  }) => {
    await openPage(browser, next, '/with-error')

    await click(browser, 'button')
    const initialRandom = await readText(browser, '#random-number', 10_000)

    await browser.evaluate('window.next.router.prefetch("/")')

    // confirm the error component was not re-rendered
    expect(await readText(browser, '#random-number')).toBe(initialRandom)
  })

  test('should immediately render the loading state for a dynamic segment when fetched from higher up in the tree', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Reveal the accordion and wait for prefetch - should get loading state
    const link = await act(
      async () => {
        const reveal = await waitForElement(browser, '#accordion-to-dynamic-page', 5_000)
        await reveal.click()
        return waitForElement(browser, '#to-dynamic-page', 5_000)
      },
      { includes: 'Loading Prefetch Auto' }
    )

    // Click the link to navigate - should trigger dynamic data fetch
    const loadingText = await act(
      async () => {
        await link.click()
        return readText(browser, '#loading-text')
      },
      { includes: 'prefetch-auto-page-data' }
    )
    expect(loadingText).toBe('Loading Prefetch Auto')

    // Wait for final data to appear
    await waitForElement(browser, '#prefetch-auto-page-data')
  })

  test('treats a loading boundary prefetch as complete for the segments above the boundary', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // The route is dynamic, so it can't be prefetched per segment. The
    // prefetch renders down to the loading boundary, so it includes the
    // layouts but not the page.
    await act(async () => {
      const reveal = await waitForElement(browser, '#accordion-to-loading-boundary-target', 5_000)
      await reveal.click()
    }, [{ includes: '[lb-outer-layout]' }, { includes: '[lb-page]', block: 'reject' }])

    // The navigation requests only the page below the boundary. The layouts
    // above it are not requested again.
    await act(async () => {
      const link = await waitForElement(browser, '#to-loading-boundary-target', 5_000)
      await link.click()
    }, [
      { includes: '[lb-page]' },
      { includes: '[lb-outer-layout]', block: 'reject' },
      { includes: '[lb-inner-layout]', block: 'reject' },
    ])
    expect(await readText(browser, '#loading-boundary-outer-layout')).toBe(
      'Outer layout [lb-outer-layout]'
    )
    expect(await readText(browser, '#loading-boundary-inner-layout')).toBe(
      'Inner layout [lb-inner-layout]'
    )
    expect(await readText(browser, '#loading-boundary-page')).toBe('Page content [lb-page]')
  })

  test('should not unintentionally modify the requested prefetch by escaping the uri encoded query params', async ({
    browser,
  }) => {
    const rscRequests: string[] = []
    await openPage(browser, next, '/uri-encoded-prefetch', {
      beforePageLoad(page) {
        page.on('request', async (req) => {
          const url = new URL(req.url())
          if (url.searchParams.has('_rsc')) {
            rscRequests.push(url.pathname + url.search)
          }
        })
      },
    })

    // sanity check: the link should be present
    await waitForElement(browser, '#prefetch-via-link', 5_000)

    await waitForIdleNetwork()

    // The space encoding of the prefetch request should be the same as the href, and should not be replaced with a +
    await expect
      .poll(() => rscRequests.filter((req) => req.includes('/?param=with%20space')).length, {
        timeout: 3_000,
      })
      .toBeGreaterThanOrEqual(1)

    const initialRequestCount = rscRequests.filter((req) =>
      req.includes('/?param=with%20space')
    ).length

    // Click the link
    await click(browser, '#prefetch-via-link')

    // Assert that we're on the homepage (check for accordion since links are hidden)
    await expect(browser.locator('#accordion-to-dashboard')).toBeVisible({ timeout: 3_000 })

    await waitForIdleNetwork()

    // No new requests should be made since it is correctly prefetched
    await expect
      .poll(() => rscRequests.filter((req) => req.includes('/?param=with%20space')).length, {
        timeout: 3_000,
      })
      .toBe(initialRequestCount)
  })

  // Deploy mode exclusion: This nested suite asserts runtime logs from the
  // local Next.js process.
  if (process.env.NEXT_TEST_MODE !== 'deploy') {
    test.describe('dynamic rendering', () => {
      for (const basePath of ['/force-dynamic', '/revalidate-0']) {
        test.describe(basePath, () => {
          test('should not re-render layout when navigating between sub-pages', async ({
            browser,
          }) => {
            const logStartIndex = (await next.get<string>('cliOutput')).length

            await openPage(browser, next, `${basePath}/test-page`)
            let initialRandomNumber = await readText(browser, '#random-number')
            await click(browser, `[href="${basePath}/test-page/sub-page"]`)

            await expect(browser.locator('#sub-page').first()).toBeAttached({ timeout: 3_000 })

            const newRandomNumber = await readText(browser, '#random-number')

            expect(initialRandomNumber).toBe(newRandomNumber)

            await expect
              .poll(
                async () =>
                  (await next.get<string>('cliOutput'))
                    .slice(logStartIndex)
                    .split('rendering dynamic layout').length - 1,
                { timeout: 3_000 }
              )
              .toBe(1)
          })

          test('should update search params following a link click', async ({ browser }) => {
            await openPage(browser, next, `${basePath}/search-params`)
            await expectSearchParams(browser, /{}/)
            await click(browser, '[href="?foo=true"]')
            await expectSearchParams(browser, /{"foo":"true"}/)
            await click(browser, `[href="${basePath}/search-params"]`)
            await expectSearchParams(browser, /{}/)
            await click(browser, '[href="?foo=true"]')
            await expectSearchParams(browser, /{"foo":"true"}/)
          })
        })
      }
    })
  }

  test.describe('invalid URLs', () => {
    test('should not throw when an invalid URL is passed to Link', async ({ browser }) => {
      await openPage(browser, next, '/invalid-url/from-link')

      await expect(browser.locator('h1').first()).toBeAttached({ timeout: 3_000 })
      expect(await readText(browser, 'h1')).toEqual('Hello, world!')
    })

    test('should throw when an invalid URL is passed to router.prefetch', async ({ browser }) => {
      await openPage(browser, next, '/invalid-url/from-router-prefetch')

      await expect(browser.locator('h1').first()).toBeAttached({ timeout: 3_000 })
      expect(await readText(browser, 'h1')).toEqual('A prefetch threw an error')
    })
  })

  test.describe('fetch priority', () => {
    test('should prefetch links in viewport with low priority', async ({ browser }) => {
      const requests: { priority: string; url: string }[] = []
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          page.on('request', async (req) => {
            const url = new URL(req.url())
            const headers = await req.allHeaders()
            if (headers['rsc']) {
              requests.push({
                priority: headers['next-test-fetch-priority'],
                url: url.pathname,
              })
            }
          })
        },
      })

      // Reveal an accordion to trigger prefetch
      await click(browser, '#accordion-to-static-page')
      await waitForIdleNetwork()

      await expect(() => {
        const staticPageRequests = requests.filter((req) => req.url === '/static-page')
        expect(staticPageRequests.length).toBeGreaterThan(0)
        expect(staticPageRequests.every((req) => req.priority === 'low')).toBe(true)
      }).toPass({ timeout: 3_000 })
    })

    test('should have an auto priority for all other fetch operations', async ({ browser }) => {
      const requests: { priority: string; url: string }[] = []
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          page.on('request', async (req) => {
            const url = new URL(req.url())
            const headers = await req.allHeaders()
            if (headers['rsc']) {
              requests.push({
                priority: headers['next-test-fetch-priority'],
                url: url.pathname,
              })
            }
          })
        },
      })

      // Reveal the dashboard accordion
      await click(browser, '#accordion-to-dashboard')
      await waitForElement(browser, '#to-dashboard')

      // Click to navigate
      await click(browser, '#to-dashboard')
      await waitForIdleNetwork()

      await expect(() => {
        const dashboardRequests = requests.filter((req) => req.url === '/dashboard')
        expect(dashboardRequests.length).toBeGreaterThanOrEqual(2)
        // Should have at least one low priority prefetch request
        expect(dashboardRequests.some((req) => req.priority === 'low')).toBe(true)
        // Should have at least one auto priority fetch to fill in missing data
        expect(dashboardRequests.some((req) => req.priority === 'auto')).toBe(true)
      }).toPass({ timeout: 3_000 })
    })

    test('should respect multiple prefetch types to the same URL', async ({ browser }) => {
      let interceptRequests = false

      await openPage(browser, next, '/prefetch-race', {
        async beforePageLoad(page) {
          await page.route('**/force-dynamic/**', async (route) => {
            if (!interceptRequests) {
              return route.continue()
            }

            const request = route.request()
            const headers = await request.allHeaders()

            if (headers['rsc'] === '1') {
              // intentionally stall the request,
              // as after the initial page load, there shouldn't be any additional fetches
              // since the data should already be available.
            } else {
              await route.continue()
            }
          })
        },
      })

      await waitForIdleNetwork()
      interceptRequests = true

      await click(browser, '[href="/force-dynamic/test-page"]')
      await waitForElement(browser, '#test-page')
    })
  })
})
