// Ported from test/e2e/app-dir/interception-segments-two-levels-above/interception-segments-two-levels-above.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('interception-segments-two-levels-above', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/interception-segments-two-levels-above/interception-segments-two-levels-above.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should work when interception route is paired with segments two levels above', async ({
    browser,
  }) => {
    await openPage(browser, next, '/foo/bar')

    await browser.locator('[href="/hoge"]').click()
    await expect(browser.locator('#intercepted')).toHaveText(/intercepted/, { timeout: 3_000 })
  })

  test('should intercept consistently with back/forward navigation', async ({ browser }) => {
    // Test that interception works correctly with browser back/forward
    await openPage(browser, next, '/foo/bar')

    // Navigate with interception
    await browser.locator('[href="/hoge"]').click()
    await expect(browser.locator('#intercepted')).toHaveText(/intercepted/, { timeout: 3_000 })

    // Go back
    await browser.back()
    await expect(browser).toHaveURL(/\/foo\/bar/, { timeout: 3_000 })

    // Go forward - should show the intercepted version again
    await browser.forward()
    await expect(browser.locator('#intercepted')).toHaveText(/intercepted/, { timeout: 3_000 })
  })

  test('should intercept multiple times from same route', async ({ browser }) => {
    // Test that repeated interception works
    await openPage(browser, next, '/foo/bar')

    for (let i = 0; i < 2; i++) {
      await expect(async () => {
        await browser.locator('[href="/hoge"]').click()
      }).toPass({ timeout: 3_000, intervals: [500] })

      await expect(browser.locator('#intercepted')).toHaveText(/intercepted/, { timeout: 3_000 })

      await browser.back()

      await expect(async () => {
        const url = await browser.url()
        expect(url).toContain('/foo/bar')

        await browser.locator('[href="/hoge"]').waitFor()
      }).toPass({ timeout: 3_000, intervals: [500] })
    }
  })
})
