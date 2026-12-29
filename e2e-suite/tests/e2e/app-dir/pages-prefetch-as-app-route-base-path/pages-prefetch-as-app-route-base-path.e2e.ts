// Ported from test/e2e/app-dir/pages-prefetch-as-app-route-base-path/pages-prefetch-as-app-route-base-path.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('pages router - prefetch of an app route that starts with the basePath', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/pages-prefetch-as-app-route-base-path/pages-prefetch-as-app-route-base-path.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // `router.prefetch()` is a no-op in development, so the client router filter
  // marker is only ever written by production builds.
  const skip = isNextDev && '`router.prefetch()` is a no-op in development'
  test.describe('production mode', { skip }, () => {
    async function hoverAppLink(browser: Browser) {
      await browser.evaluate('window.beforeNav = 1')
      await browser.locator('#app-link').hover()

      await expect
        .poll(
          () =>
            browser.evaluate<boolean>(
              "window.next.router.components['/docs']?.__appRouter ?? false"
            ),
          { timeout: 3000 }
        )
        .toBe(true)
    }

    test('should hard navigate to the app route when the link is clicked', async ({ browser }) => {
      await openPage(browser, next, '/docs')
      await hoverAppLink(browser)

      await browser.locator('#app-link').click()
      await browser.locator('#app-page').waitFor({ timeout: 10_000 })

      expect(await browser.evaluate('typeof window.beforeNav')).toBe('undefined')
      expect(await browser.evaluate('location.pathname')).toBe('/docs/docs')
    })

    test('should keep shallow navigation working on the index page after prefetching the link', async ({
      browser,
    }) => {
      await openPage(browser, next, '/docs')
      await hoverAppLink(browser)

      await browser.locator('#tab-b').click()
      await expect(browser.locator('#tab')).toHaveText('b', { timeout: 3000 })

      // a hard navigation would have reset the flag
      expect(await browser.evaluate('window.beforeNav')).toBe(1)
      expect(await browser.evaluate('location.pathname')).toBe('/docs')
      expect(await browser.evaluate('location.search')).toBe('?tab=b')
    })
  })
})
