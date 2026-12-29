// Ported from test/e2e/app-dir/hash-canonical-url-retry/hash-canonical-url-retry.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// A navigation that is redirected and retried must not carry the old hash
// into later navigations on the destination route.
test.describe('hash canonical url - redirect retry', { skip: forceGate('prefetching') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/hash-canonical-url-retry/hash-canonical-url-retry.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function currentUrl(browser: Browser) {
    return new URL(await browser.url())
  }

  async function navigateToRedirectedRoute(browser: Browser) {
    await openPage(browser, next, '/two')
    await browser.locator('#page').first().waitFor({ timeout: 10_000 })

    // Reveal the link (prefetch is disabled, so no request fires here) and
    // click it. The proxy redirects /a -> / and rewrites / -> /a, so the
    // navigation commits one URL and then has to correct it.
    await browser.locator('input[data-link-accordion="/a#modal"]').first().click()
    await browser.locator('a[href="/a#modal"]').first().click()

    await browser.locator('#home').first().waitFor({ timeout: 10_000 })
  }

  test('should settle on the redirect destination', async ({ browser }) => {
    await navigateToRedirectedRoute(browser)

    await expect(async () => {
      const url = await currentUrl(browser)
      expect(url.pathname).toBe('/')
    }).toPass({ timeout: 3_000 })
  })

  test('should not produce a double fragment on a push after a redirect retry', async ({
    browser,
  }) => {
    await navigateToRedirectedRoute(browser)

    await browser.locator('#push-other-hash').first().click()

    await expect(async () => {
      const url = await currentUrl(browser)
      expect(url.pathname).toBe('/')
      expect(url.hash).toBe('#other')
    }).toPass({ timeout: 3_000 })
  })

  test('should clear the hash on a replace after a redirect retry', async ({ browser }) => {
    await navigateToRedirectedRoute(browser)

    await browser.locator('#push-other-hash').first().click()
    await expect(async () => {
      expect((await currentUrl(browser)).hash).toBe('#other')
    }).toPass({ timeout: 3_000 })

    await browser.locator('#replace-without-hash').first().click()

    await expect(async () => {
      const url = await currentUrl(browser)
      expect(url.pathname).toBe('/')
      expect(url.hash).toBe('')
    }).toPass({ timeout: 3_000 })
  })
})
