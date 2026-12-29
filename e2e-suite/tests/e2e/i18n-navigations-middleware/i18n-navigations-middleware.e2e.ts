// Ported from test/e2e/i18n-navigations-middleware/i18n-navigations-middleware.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('i18n-navigations-middleware', () => {
  const next = createNextApp({
    source: 'test/e2e/i18n-navigations-middleware/i18n-navigations-middleware.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should respect selected locale when navigating to a dynamic route', async ({ browser }) => {
    await openPage(browser, next, '/')
    // change to "de" locale
    await browser.locator("[href='/de']").click()
    const dynamicLink = browser.locator("[href='/de/dynamic/1']")
    await dynamicLink.waitFor({ timeout: 10_000 })
    await expect(browser.locator('#current-locale')).toHaveText('Current locale: de')

    // navigate to dynamic route
    await dynamicLink.click()

    // the locale should still be "de"
    await expect(browser.locator('#dynamic-locale')).toHaveText('Locale: de')
  })

  test('should respect selected locale when navigating to a static route', async ({ browser }) => {
    await openPage(browser, next, '/')
    // change to "de" locale
    await browser.locator("[href='/de']").click()
    const staticLink = browser.locator("[href='/de/static']")
    await staticLink.waitFor({ timeout: 10_000 })
    await expect(browser.locator('#current-locale')).toHaveText('Current locale: de')

    // navigate to static route
    await staticLink.click()

    // the locale should still be "de"
    await expect(browser.locator('#static-locale')).toHaveText('Locale: de')
  })
})
