// Ported from test/e2e/app-dir/segment-cache/cached-navigations/cached-navigations-partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate, gate } from '../../../../../support/gate.ts'
import { livePage } from '../../../../../support/live-page.ts'
import { createNextApp, fileRef } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { element } from '../../element.util.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

// The `partial-prefetching` fixture enables Partial Prefetching globally via
// the next-config `partialPrefetching: true`, which opts every route into
// runtime Cached Navigations even without a per-segment `prefetch` config.
test.describe('cached navigations - global partialPrefetching', { skip: forceGate('!dev') }, () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/segment-cache/cached-navigations/cached-navigations-partial-prefetching.test.ts',
    setup: { files: fileRef('partial-prefetching') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('runtime-caches a route that has no per-segment prefetch config', async ({ browser }) => {
    await openPage(browser, next, '/', {
      async beforePageLoad() {
        await browser.clock.install()
      },
    })
    const act = createRouterAct(livePage())

    // First navigation to /runtime-prefetchable — a route that reads request
    // data but does NOT export any `prefetch` config. The link uses
    // prefetch={false}, so this is a plain navigation with no prefetch.
    await act(
      async () => {
        await (await element(browser, 'a[href="/runtime-prefetchable"]')).click()
      },
      { includes: 'Dynamic content' }
    )

    await expect(await element(browser, '#cached-content')).toContainText('Cached content')

    // Navigate back to home
    await browser.back()
    await expect(await element(browser, 'h1')).toHaveText('Home')

    // Second navigation — under the global `partialPrefetching` config, the
    // request-derived content (searchParams, cookies, headers) was
    // runtime-cached from the first navigation and shows instantly, even with
    // the dynamic request blocked. Only the truly dynamic connection() content
    // needs a server request.
    await act(async () => {
      await act(
        async () => {
          await (await element(browser, 'a[href="/runtime-prefetchable"]')).click()
        },
        {
          includes: 'Dynamic content',
          block: true,
        }
      )

      await expect(await element(browser, '#cached-content')).toContainText('Cached content')
      await expect(await element(browser, '#search-params-boundary')).toContainText(
        'Search params:'
      )
      await expect(await element(browser, '#cookies-boundary')).toContainText('Cookie:')
      await expect(await element(browser, '#headers-boundary')).toContainText('Header:')
      await expect(await element(browser, '#navigation-boundary')).toContainText(
        'Navigation content'
      )
      await expect(await element(browser, '#prefetch-boundary')).toContainText('Prefetch content')

      // Only connection() shows a Suspense fallback — it's truly dynamic.
      await expect(await element(browser, '#connection-boundary')).toHaveText(
        'Loading connection...'
      )
    })

    // After unblocking, the dynamic content resolves too.
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')
  })

  test('cache values are consistent across the HTML shell, static prefetches, and cached navigations', async ({
    browser,
  }) => {
    const href = '/cache-from-rdc'
    const htmlId = 'cached-data'

    // The document must be a cache hit before prefetching starts. Otherwise ISR
    // could replace the cached value between requests.
    let cachedValueFromHTML = ''
    await expect(async () => {
      const response = await fetch(next.url + href)
      expect(response.status).toBe(200)
      const $ = cheerio.load(await response.text())
      cachedValueFromHTML = $(`#${htmlId}`).text()
      expect(cachedValueFromHTML).not.toBe('')
      if (await gate(next, 'vercel')) {
        expect(response.headers.get('x-vercel-cache')).toBe('HIT')
      }
    }).toPass({ timeout: isNextDeploy ? 30_000 : 3_000 })

    await openPage(browser, next, '/')
    const act = createRouterAct(livePage(), { includeAppShellRequests: true })

    // Reveal a link to the page. This should result in a static prefetch.
    await act(async () => {
      const linkToggle = await element(
        browser,
        `[data-prefetch="auto"] input[data-link-accordion="${href}"]`
      )
      await linkToggle.click()
    }, [
      {
        includes: cachedValueFromHTML,
        kind: 'static',
      },
    ])

    //===========================
    // Test client navigation
    //===========================

    // Navigate to the page.
    await act(async () => {
      await (await element(browser, `[data-prefetch="auto"] a[href="${href}"]`)).click()

      // The prefetched shell must match the document before act releases the
      // navigation response.
      await expect(await element(browser, `#${htmlId}`)).toHaveText(cachedValueFromHTML)
    }, [{ includes: 'Navigation-only runtime data' }])

    await expect(await element(browser, '#runtime-data')).toHaveText('Navigation-only runtime data')

    // The navigation response should also contain the same cache value.
    await expect(await element(browser, `#${htmlId}`)).toHaveText(cachedValueFromHTML)

    // Navigate back to the index page.
    await act(async () => (await element(browser, 'a[href="/"]')).click(), 'no-requests')
    // Then, navigate to the page again (without a prefetch).
    // All the UI is cacheable, so it should be re-used from the client
    // navigation, and we should navigate without any extra requests.
    await act(async () => {
      await (await element(browser, `[data-prefetch="false"] a[href="${href}"]`)).click()
    }, 'no-requests')

    await expect(await element(browser, '#runtime-data')).toHaveText('Navigation-only runtime data')

    // The cached client navigation should have the same cache value.
    await expect(await element(browser, `#${htmlId}`)).toHaveText(cachedValueFromHTML)

    //===========================
    // Test initial load
    //===========================

    await browser.reload()

    await expect(await element(browser, '#runtime-data')).toHaveText('Navigation-only runtime data')
    // The initial load should have the same cache value.
    await expect(await element(browser, `#${htmlId}`)).toHaveText(cachedValueFromHTML)

    // Navigate to the index page.
    await act(async () => (await element(browser, 'a[href="/"]')).click())
    // Then, navigate back to the page without a prefetch.
    // All the UI is cacheable, so it should be re-used from the initial
    // load, and we should navigate without any extra requests.
    await act(async () => {
      await (await element(browser, `[data-prefetch="false"] a[href="${href}"]`)).click()
    }, 'no-requests')

    await expect(await element(browser, '#runtime-data')).toHaveText('Navigation-only runtime data')

    // The cached navigation should have the same cache value.
    await expect(await element(browser, `#${htmlId}`)).toHaveText(cachedValueFromHTML)
  })
})
