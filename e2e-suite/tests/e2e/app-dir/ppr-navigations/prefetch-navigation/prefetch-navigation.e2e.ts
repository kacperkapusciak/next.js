// Ported from test/e2e/app-dir/ppr-navigations/prefetch-navigation/prefetch-navigation.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../../../support/live-page.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

// TODO(NAR-423): Migrate to Cache Components.
test.describe('prefetch-navigation', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/ppr-navigations/prefetch-navigation/prefetch-navigation.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('is skipped in dev because there are no prefetches', () => {})
    return
  }

  test('should render the prefetch without waiting for the RSC request', async ({ browser }) => {
    const rscRequestPromise = new Map<string, { resolve: () => Promise<void> }>()
    await openPage(browser, next, '/catch-all/1', {
      async beforePageLoad(page) {
        await page.route('**/catch-all/**', async (route) => {
          const request = route.request()
          const headers = await request.allHeaders()
          const url = new URL(request.url())
          const pathname = url.pathname

          if (headers['rsc'] === '1' && !headers['next-router-prefetch']) {
            // Create a promise that will be resolved by the later test code
            let resolvePromise: () => void
            const promise = new Promise<void>((res) => {
              resolvePromise = res
            })

            if (rscRequestPromise.has(pathname)) {
              throw new Error('Duplicate request')
            }

            rscRequestPromise.set(pathname, {
              resolve: async () => {
                await route.continue()
                // wait a moment to ensure the response is received
                await new Promise((res) => setTimeout(res, 500))
                resolvePromise()
              },
            })

            // Await the promise to effectively stall the request
            await promise
          } else {
            await route.continue()
          }
        })
      },
    })

    // Confirm the initial slug params are correct & present
    const params = browser.locator('#params').first()
    await expect(params).toHaveText('Params: {"slug":["1"]}')
    await browser.locator('#dynamic-page-1').first().waitFor({ timeout: 10_000 })

    await waitForIdleNetwork()

    // Navigate to the other page
    await browser.locator('a[href="/catch-all/2"]').first().click()
    await browser.locator('#dynamic-page-2').waitFor({ timeout: 10_000 })

    // In `beforePageLoad`, we've stalled the RSC request for this page.
    // We should still expect to see the prefetch applied while the request is pending.
    await expect(params).toHaveText('Params: {"slug":["2"]}')

    // Resolve the request to allow the page to finish loading
    await rscRequestPromise.get('/catch-all/2')!.resolve()

    // Now go back to the first page to make sure that the server seeded
    // prefetch cache entry behaves the same as one that is retrieved
    // from the client prefetch.
    await browser.locator('a[href="/catch-all/1"]').first().click()
    await browser.locator('#dynamic-page-1').first().waitFor({ timeout: 10_000 })

    await expect(params).toHaveText('Params: {"slug":["1"]}')
  })
})
