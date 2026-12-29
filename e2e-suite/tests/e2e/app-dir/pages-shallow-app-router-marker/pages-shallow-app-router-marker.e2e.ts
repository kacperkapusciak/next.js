// Ported from test/e2e/app-dir/pages-shallow-app-router-marker/pages-shallow-app-router-marker.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('pages router - shallow navigation with a stale app router marker', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/pages-shallow-app-router-marker/pages-shallow-app-router-marker.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // `router.prefetch()` is a no-op in development, so the client router filter
  // marker is only ever written by production builds.
  const skip = isNextDev && '`router.prefetch()` is a no-op in development'
  test.describe('production mode', { skip }, () => {
    test('should keep the page props and state after a prefetch marked the current route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/blog/first')
      await expect(browser.locator('#slug')).toHaveText('first')
      await expect(browser.locator('#tab')).toHaveText('a')

      await browser.locator('#counter').click()
      await expect(browser.locator('#counter')).toHaveText('1', { timeout: 3_000 })

      // `href` is the route of this page, `as` is an app route. Without the
      // fix the prefetch replaces the cached route info of this page with the
      // `{ __appRouter: true }` marker.
      await browser.locator('#prefetch-new').click()
      await expect(browser.locator('#prefetch-state')).toHaveText('done', { timeout: 3_000 })

      // a normal shallow link on the same page reads the cache entry
      await browser.locator('#tab-b').click()
      await expect(browser.locator('#tab')).toHaveText('b', { timeout: 3_000 })

      // the props from getServerSideProps and the client state must survive
      expect(await browser.locator('#slug').textContent()).toBe('first')
      expect(await browser.locator('#counter').textContent()).toBe('1')
      expect(await browser.evaluate('location.search')).toBe('?tab=b')
    })
  })
})
