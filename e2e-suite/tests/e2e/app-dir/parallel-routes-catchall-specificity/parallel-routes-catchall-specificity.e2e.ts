// Ported from test/e2e/app-dir/parallel-routes-catchall-specificity/parallel-routes-catchall-specificity.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('parallel-routes-catchall-specificity', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/parallel-routes-catchall-specificity/parallel-routes-catchall-specificity.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should match the catch-all route when navigating from a page with a similar path depth as the previously matched slot', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await browser.locator('[href="/comments/some-text"]').click()

    await browser.locator('h1').first().waitFor({ timeout: 10_000 })

    // we're matching @modal/(...comments)/[productId]
    await expect(browser.locator('h1').first()).toHaveText('Modal')

    await browser.locator('[href="/u/foobar/l"]').click()

    // we're now matching @modal/[...catchAll]
    await expect(browser.locator('h1').first()).toHaveText('Profile', { timeout: 3_000 })

    await browser.back()

    await browser.locator('[href="/trending"]').click()

    await expect(browser.locator('h1').first()).toHaveText('Trending', { timeout: 3_000 })
  })
})
