// Ported from test/e2e/app-dir/fallback-prefetch/fallback-prefetch.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('fallback-prefetch', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/fallback-prefetch/fallback-prefetch.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should prefetch the page without errors', async ({ browser }) => {
    let hasNetworkError = false
    await openPage(browser, next, '/', {
      beforePageLoad: (page) => {
        page.on('response', (response) => {
          // 304 Not Modified is a valid revalidation response (from no-cache),
          // not a network error
          if (!response.ok() && response.status() !== 304) {
            hasNetworkError = true
          }
        })
      },
    })

    // set a flag on the window to ensure we don't perform an MPA navigation when navigating to the prefetched link
    await browser.evaluate('window.beforeNav = 1')
    await browser.locator('#link-to-random').first().click()

    await browser.locator('#random-page').first().waitFor({ timeout: 10_000 })

    expect(await browser.evaluate('window.beforeNav')).toBe(1)
    expect(hasNetworkError).toBe(false)
  })
})
