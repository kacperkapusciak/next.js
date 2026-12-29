// Ported from test/e2e/app-dir/segment-cache/cached-navigations/cached-navigations-global-runtime.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../../support/live-page.ts'
import { createNextApp, fileRef, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { element } from '../../element.util.ts'

// The `global-runtime` fixture sets `partialPrefetching: true`, which makes
// every route runtime-cache its navigations regardless of whether a segment
// opted in via a `prefetch` config.
test.describe('cached navigations - global partial prefetching', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/segment-cache/cached-navigations/cached-navigations-global-runtime.test.ts',
    setup: { files: fileRef('global-runtime') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('is skipped', () => {})
    return
  }

  test('runtime-caches a route that has no per-segment prefetch config', async ({ browser }) => {
    await openPage(browser, next, '/', {
      async beforePageLoad() {
        await browser.clock.install()
      },
    })
    const act = createRouterAct(livePage())

    // First navigation to /runtime-prefetchable — a route that reads request
    // data (searchParams, cookies, headers) but has no per-segment `prefetch`
    // config. The link uses prefetch={false}, so this is a plain navigation
    // with no prefetch.
    await act(
      async () => {
        await (await element(browser, 'a[href="/runtime-prefetchable"]')).click()
      },
      { includes: 'Dynamic content' }
    )

    // Everything is visible after the full dynamic response.
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')
    await expect(await element(browser, '#search-params-boundary')).toContainText('Search params:')
    await expect(await element(browser, '#cookies-boundary')).toContainText('Cookie:')
    await expect(await element(browser, '#headers-boundary')).toContainText('Header:')
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')

    // Navigate back to home
    await browser.back()
    await expect(await element(browser, 'h1')).toHaveText('Home')

    // Second navigation — under the global flag, the request-derived content
    // (searchParams, cookies, headers) was runtime-cached from the first
    // navigation's embedded runtime prefetch stream and shows instantly, even
    // with the dynamic request blocked. Without the global flag this route
    // would only get static caching, since it never opts in via a per-segment
    // `prefetch` config. Only the truly dynamic connection() content needs a
    // server request.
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

      // Static cached content is visible.
      await expect(await element(browser, '#cached-content')).toContainText('Cached content')

      // Request-derived content is runtime-cached from the first navigation,
      // despite no per-segment opt-in.
      await expect(await element(browser, '#search-params-boundary')).toContainText(
        'Search params:'
      )
      await expect(await element(browser, '#cookies-boundary')).toContainText('Cookie:')
      await expect(await element(browser, '#headers-boundary')).toContainText('Header:')

      // Only connection() shows a Suspense fallback — it's truly dynamic.
      await expect(await element(browser, '#connection-boundary')).toHaveText(
        'Loading connection...'
      )
    })

    // After unblocking, the dynamic content resolves too.
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')
  })
})
