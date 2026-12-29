// Ported from test/e2e/app-dir/fetch-abort-on-refresh/fetch-abort-on-refresh.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { livePage } from '../../../../support/live-page.ts'

test.describe(
  'fetch-abort-on-refresh',
  { skip: Boolean(process.env.HEADLESS) && 'the back/forward cache needs a headed browser' },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/fetch-abort-on-refresh/fetch-abort-on-refresh.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should not show abort error in global error boundary when restoring from bfcache', async ({
      browser,
    }) => {
      // This test ensures that when restoring a page from the browser bfcache that was pending RSC data,
      // that the abort does not propagate to a user's error boundary.
      // Requires headed mode, as bfcache is not available in headless mode
      // (the group skips this suite when the HEADLESS env var is set).
      await openPage(browser, next, '/')

      await browser.locator('#trigger-navigation').first().click()

      await browser.locator('#root-2').first().waitFor({ timeout: 10_000 })

      // Go back to trigger bfcache restoration
      // we overwrite the typical waitUntil: 'load' option here as the event is never being triggered if we hit the bfcache
      await livePage().goBack({ waitUntil: 'commit' })

      // Check that we're back on the slow page (the page that was first redirected to, before the MPA, not the error boundary)
      // We use element checks instead of eval() because eval() triggers waitForLoadState which times out with bfcache
      const hasSlowPage = await browser.locator('#slow-page').first().isVisible()
      const hasGlobalError = await browser
        .locator('h2:has-text("Something went wrong!")')
        .first()
        .isVisible()

      expect(hasSlowPage).toBe(true)
      expect(hasGlobalError).toBe(false)
    })
  }
)
