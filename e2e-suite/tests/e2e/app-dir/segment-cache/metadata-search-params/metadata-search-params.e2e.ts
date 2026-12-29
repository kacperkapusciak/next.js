// Ported from test/e2e/app-dir/segment-cache/metadata-search-params/metadata-search-params.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createRouterAct, type RouterAct } from '../../../../../support/router-act.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { element } from '../segment-cache.util.ts'

test.describe('segment cache (metadata search params)', () => {
  if (process.env.__NEXT_CACHE_COMPONENTS === 'true') {
    test.skip('LoadingBoundary prefetching is not used with Cache Components', () => {})
    return
  }

  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/metadata-search-params/metadata-search-params.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test.skip('prefetching is disabled in development', () => {})
    return
  }

  test('does not reuse metadata across search params after a static prefetch attempt', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Start two prefetches for the same route with different search params,
    // then wait for both to settle. Neither result may replace the other under
    // a shared key.
    await act(async () => {
      const alphaToggle = await element(browser, 'input[data-link-accordion="/search?q=alpha"]')
      const betaToggle = await element(browser, 'input[data-link-accordion="/search?q=beta"]')
      await alphaToggle.click()
      await betaToggle.click()
    })

    await (await element(browser, 'a[href="/search?q=alpha"]')).click()
    await element(browser, 'h1', 10_000)
    await expect(await element(browser, 'h1')).toHaveText('Results for alpha')
    await expect(browser).toHaveTitle('Results for alpha', { timeout: 3_000 })

    // A search-only navigation that was not prefetched must also replace the
    // head, rather than leaving whichever prefetch settled last in place.
    await act(async () => {
      await (await element(browser, 'a[href="/search?q=gamma"]')).click()
    })
    await expect(async () => {
      await expect(await element(browser, 'h1')).toHaveText('Results for gamma')
      expect(await browser.evaluate(() => document.title)).toBe('Results for gamma')
    }).toPass({ timeout: 3_000 })
  })
})
