// Ported from test/e2e/router-prefetch/router-prefetch.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Router prefetch', () => {
  const next = createNextApp({
    source: 'test/e2e/router-prefetch/router-prefetch.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should resolve prefetch promise', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#prefetch-button').click()
    await expect(browser.locator('#hidden-until-click')).toHaveText('visible', {
      timeout: 10_000,
    })
  })

  if (isNextDev) {
    test('should not prefetch in development', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#prefetch-button').click()

      expect(await browser.locator('link[rel=prefetch]').count()).toBe(0)
    })
  }
})
