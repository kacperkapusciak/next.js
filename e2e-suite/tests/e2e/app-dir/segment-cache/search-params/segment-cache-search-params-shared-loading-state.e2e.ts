// Ported from test/e2e/app-dir/segment-cache/search-params/segment-cache-search-params-shared-loading-state.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../../support/router-act.ts'

test.describe('segment cache (search params shared loading state)', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/segment-cache/search-params/segment-cache-search-params-shared-loading-state.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())
  if (isNextDev) {
    test('prefetching is disabled', () => {})
    return
  }

  test(
    "if there's no matching prefetch entry for a page with particulular " +
      'search params, optimistically reuse a prefetch entry with the same ' +
      'pathname and different search params',
    async ({ browser }) => {
      let act!: RouterAct
      await openPage(browser, next, '/search-params-shared-loading-state', {
        beforePageLoad(page) {
          act = createRouterAct(page)
        },
      })

      // Reveal and prefetch the link without search params
      const revealFirstLink = browser.locator(
        'input[data-link-accordion="/search-params-shared-loading-state/target-page"]'
      )
      await revealFirstLink.waitFor({ timeout: 5_000 })
      await act(
        async () => {
          await revealFirstLink.click()
        },
        {
          includes: 'Static content',
        }
      )

      // Reveal the second link (with search params) but block its prefetch.
      await act(async () => {
        // Block any prefetch requests when revealing the second link. We're
        // going to test what happens if the navigation happens before the
        // prefetch is fulfilled.
        const revealSecondLink = browser.locator(
          'input[data-link-accordion="/search-params-shared-loading-state/target-page?param=test"]'
        )
        await revealSecondLink.waitFor({ timeout: 5_000 })
        await act(async () => {
          await revealSecondLink.click()
        }, 'block')

        // Navigate to the target page.
        const link = browser.locator(
          'a[href="/search-params-shared-loading-state/target-page?param=test"]'
        )
        await link.waitFor({ timeout: 5_000 })
        await act(
          async () => {
            await link.click()
          },
          // This should not make any additional requests, because the target
          // page is fully static and there was already a cached prefetch to
          // the same pathname. Even though the search params are different,
          // we're able to reuse that response.
          'no-requests'
        )

        // Verify the navigation completed successfully
        const staticContent = browser.locator('#static-content')
        await staticContent.waitFor({ timeout: 5_000 })
        await expect(staticContent).toHaveText('Static content')
        const searchParamsContent = browser.locator('#search-params-content')
        await searchParamsContent.waitFor({ timeout: 5_000 })
        await expect(searchParamsContent).toHaveText('Search param value: test')
      }, 'no-requests')
    }
  )
})
