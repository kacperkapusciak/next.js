// Ported from test/e2e/app-dir/concurrent-navigations/server-patch-history.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('server patch - history entry', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/concurrent-navigations/server-patch-history.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('skipped in dev mode', () => {})
    return
  }

  // When a navigation suspends and then triggers a server patch (tree
  // mismatch retry), the retry should preserve the original transition's
  // push/replace intent. Because the suspended transition hasn't committed
  // to the browser history yet, the retry inherits its navigate type so
  // that pushState still runs when the entangled transitions eventually
  // commit together.
  test('server patch preserves the push intent of a suspended transition', async ({ browser }) => {
    await openPage(browser, next, '/push-search-params')

    await expect(browser.locator('#home-page')).toContainText('Home', { timeout: 3_000 })

    // Navigate to the same page with different search params. The transition
    // suspends while fetching data, and the server response triggers a tree
    // mismatch, causing a server patch retry.
    await browser.locator('#push-button').click()

    await expect.poll(() => browser.url(), { timeout: 3_000 }).toContain('test=pass')

    // The navigation should have created a new history entry despite the
    // server patch retry, so the back button returns to the original URL.
    await browser.back()

    await expect(async () => {
      const url = await browser.url()
      expect(url).not.toContain('test=pass')
      expect(new URL(url).pathname).toBe('/push-search-params')
    }).toPass({ timeout: 3_000 })
  })
})
