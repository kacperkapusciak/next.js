// Ported from test/e2e/app-dir/app-prefetch-static/app-prefetch-static.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-prefetch-static', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-prefetch-static/app-prefetch-static.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('should skip next dev', () => {})
    return
  }

  test('should correctly navigate between static & dynamic pages', async ({ browser }) => {
    await openPage(browser, next, '/')
    // Ensure the page is prefetched
    await waitForIdleNetwork()

    await browser.locator('#static-prefetch').click()

    await expect(browser.locator('#static-prefetch-page')).toHaveText(
      'Hello from Static Prefetch Page'
    )

    await browser.locator('#dynamic-prefetch').click()

    await expect(browser.locator('#dynamic-prefetch-page')).toHaveText(
      'Hello from Dynamic Prefetch Page'
    )

    await browser.locator('#static-prefetch').click()

    await expect(browser.locator('#static-prefetch-page')).toHaveText(
      'Hello from Static Prefetch Page'
    )
  })
})
