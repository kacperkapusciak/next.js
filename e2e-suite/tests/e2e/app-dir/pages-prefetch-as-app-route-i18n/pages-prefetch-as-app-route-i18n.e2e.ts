// Ported from test/e2e/app-dir/pages-prefetch-as-app-route-i18n/pages-prefetch-as-app-route-i18n.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('pages router - prefetch marker keeps the effective locale', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/pages-prefetch-as-app-route-i18n/pages-prefetch-as-app-route-i18n.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // `router.prefetch()` is a no-op in development, so the client router filter
  // marker is only ever written by production builds.
  const skip = isNextDev && '`router.prefetch()` is a no-op in development'
  test.describe('production mode', { skip }, () => {
    test('should keep the English navigation client-side after prefetching the French-only redirect', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await browser.evaluate('window.beforeNav = 1')
      await browser.locator('#fr-legacy-link').hover()

      // wait until the prefetch has matched `/fr/legacy` and stored its marker
      await expect
        .poll(
          () =>
            browser.evaluate<boolean>(
              "window.next.router.components['/fr/legacy']?.__appRouter ?? false"
            ),
          { timeout: 3000 }
        )
        .toBe(true)

      await browser.locator('#en-legacy-link').click()
      await browser.locator('#legacy-page').waitFor({ timeout: 10_000 })

      // a hard navigation would have reset the flag
      expect(await browser.evaluate('window.beforeNav ?? null')).toBe(1)
      expect(await browser.evaluate('location.pathname')).toBe('/legacy')
    })
  })
})
