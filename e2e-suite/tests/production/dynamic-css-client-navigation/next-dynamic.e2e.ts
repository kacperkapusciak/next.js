// Ported from test/production/dynamic-css-client-navigation/next-dynamic.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const readButtonColor = (browser: Browser) =>
  browser.evaluate(() => getComputedStyle(document.querySelector('#red-button')!).backgroundColor)

for (const runtime of ['edge', 'nodejs']) {
  test.describe(`dynamic-css-client-navigation next/dynamic ${runtime}`, () => {
    const next = createNextApp({
      source: 'test/production/dynamic-css-client-navigation/next-dynamic.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test(`should not remove style when navigating from static imported component to next/dynamic at runtime ${runtime}`, async ({
      browser,
    }) => {
      await openPage(browser, next, `/${runtime}`)
      const link = browser.locator(`a[href="/${runtime}/next-dynamic"]`)
      await link.click()

      // Wait for the source page to unmount so #red-button belongs to the
      // destination route rather than the static button on /${runtime}.
      await expect(link).not.toBeAttached({ timeout: 3_000 })

      await expect(browser.locator('#red-button')).toHaveText('Red Button', { timeout: 10_000 })

      expect(await readButtonColor(browser)).toBe('rgb(255, 0, 0)')
    })

    test(`should not remove style when navigating from static imported component to next/dynamic with ssr: false at runtime ${runtime}`, async ({
      browser,
    }) => {
      await openPage(browser, next, `/${runtime}`)
      const link = browser.locator(`a[href="/${runtime}/next-dynamic-ssr-false"]`)
      await link.click()

      await expect(link).not.toBeAttached({ timeout: 3_000 })

      await expect(browser.locator('#red-button')).toHaveText('Red Button', { timeout: 10_000 })

      expect(await readButtonColor(browser)).toBe('rgb(255, 0, 0)')
    })
  })
}
