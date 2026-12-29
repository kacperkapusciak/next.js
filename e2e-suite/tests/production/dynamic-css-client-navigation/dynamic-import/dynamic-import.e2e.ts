// Ported from test/production/dynamic-css-client-navigation/dynamic-import/dynamic-import.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

for (const runtime of ['edge', 'nodejs']) {
  test.describe(`dynamic-css-client-navigation dynamic import ${runtime}`, () => {
    const next = createNextApp({
      source:
        'test/production/dynamic-css-client-navigation/dynamic-import/dynamic-import.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test(`should not remove style when navigating from static imported component to dynamic import at runtime ${runtime}`, async ({
      browser,
    }) => {
      await openPage(browser, next, `/${runtime}`)
      const link = browser.locator(`a[href="/${runtime}/dynamic-import"]`)
      await link.click()

      await expect(link).toHaveCount(0, { timeout: 3000 })

      await browser.locator('#red-button').waitFor()
      await expect(browser.locator('#red-button')).toHaveText('Red Button')

      const buttonBgColor = await browser.evaluate(
        () => getComputedStyle(document.querySelector('#red-button')!).backgroundColor
      )

      expect(buttonBgColor).toBe('rgb(255, 0, 0)')
    })
  })
}
