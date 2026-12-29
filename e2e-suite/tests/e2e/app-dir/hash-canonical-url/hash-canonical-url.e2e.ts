// Ported from test/e2e/app-dir/hash-canonical-url/hash-canonical-url.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// Navigating to a different hash, or clearing it, must replace the current
// hash, however the route was first reached.
test.describe('hash canonical url', { skip: forceGate('prefetching') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/hash-canonical-url/hash-canonical-url.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function currentUrl(browser: Browser) {
    return new URL(await browser.url())
  }

  test.describe('after a direct load with a hash', () => {
    // https://github.com/vercel/next.js/issues/96714
    test('should clear the hash on replace after a direct entry with a hash', async ({
      browser,
    }) => {
      await openPage(browser, next, '/initial/123#modal')
      await browser.locator('#initial').first().waitFor({ timeout: 10_000 })

      await browser.locator('#replace-without-hash').first().click()

      await expect(async () => {
        const url = await currentUrl(browser)
        expect(url.pathname).toBe('/initial/123')
        expect(url.hash).toBe('')
      }).toPass({ timeout: 3_000 })
    })

    test('should not produce a double fragment on push after a direct entry with a hash', async ({
      browser,
    }) => {
      await openPage(browser, next, '/initial/123#modal')
      await browser.locator('#initial').first().waitFor({ timeout: 10_000 })

      await browser.locator('#push-other-hash').first().click()

      await expect(async () => {
        const url = await currentUrl(browser)
        expect(url.pathname).toBe('/initial/123')
        expect(url.hash).toBe('#other')
      }).toPass({ timeout: 3_000 })
    })
  })

  test.describe('after a server action', () => {
    test('should clear the hash on replace after a revalidating action', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#to-action').first().click()
      await browser.locator('#action').first().waitFor({ timeout: 10_000 })

      await browser.locator('#run-revalidate').first().click()
      await browser.locator('#revalidated').first().waitFor({ timeout: 10_000 })

      // The action itself must not change the address.
      await expect(async () => {
        const url = await currentUrl(browser)
        expect(url.pathname).toBe('/action/123')
        expect(url.hash).toBe('#modal')
      }).toPass({ timeout: 3_000 })

      await browser.locator('#replace-without-hash').first().click()

      await expect(async () => {
        const url = await currentUrl(browser)
        expect(url.pathname).toBe('/action/123')
        expect(url.hash).toBe('')
      }).toPass({ timeout: 3_000 })
    })

    test('should not produce a double fragment on push after a revalidating action', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await browser.locator('#to-action').first().click()
      await browser.locator('#action').first().waitFor({ timeout: 10_000 })

      await browser.locator('#run-revalidate').first().click()
      await browser.locator('#revalidated').first().waitFor({ timeout: 10_000 })

      await expect(async () => {
        const url = await currentUrl(browser)
        expect(url.hash).toBe('#modal')
      }).toPass({ timeout: 3_000 })

      await browser.locator('#push-other-hash').first().click()

      await expect(async () => {
        const url = await currentUrl(browser)
        expect(url.pathname).toBe('/action/123')
        expect(url.hash).toBe('#other')
      }).toPass({ timeout: 3_000 })
    })

    test('should keep the hash of a redirect issued by an action', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#to-action').first().click()
      await browser.locator('#action').first().waitFor({ timeout: 10_000 })

      await browser.locator('#run-redirect-with-hash').first().click()
      await browser.locator('#redirect-target').first().waitFor({ timeout: 10_000 })

      await expect(async () => {
        const url = await currentUrl(browser)
        expect(url.pathname).toBe('/redirect-target')
        expect(url.hash).toBe('#section')
      }).toPass({ timeout: 3_000 })
    })
  })

  test.describe('after a prefetched link', () => {
    test('should clear the hash on replace after arriving via a prefetched link', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await browser.locator('#to-prefetch').first().click()
      await browser.locator('#prefetch').first().waitFor({ timeout: 10_000 })

      await expect(async () => {
        const url = await currentUrl(browser)
        expect(url.hash).toBe('#modal')
      }).toPass({ timeout: 3_000 })

      await browser.locator('#replace-without-hash').first().click()

      await expect(async () => {
        const url = await currentUrl(browser)
        expect(url.pathname).toBe('/prefetch/123')
        expect(url.hash).toBe('')
      }).toPass({ timeout: 3_000 })
    })
  })
})
