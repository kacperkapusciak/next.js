// Ported from test/e2e/i18n-support-same-page-hash-change/i18n-support-same-page-hash-change.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Hash changes i18n', () => {
  const next = createNextApp({
    source:
      'test/e2e/i18n-support-same-page-hash-change/i18n-support-same-page-hash-change.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const expectInPage = (browser: Browser, expression: string, expected: string) =>
    expect.poll(() => browser.evaluate(expression), { timeout: 3000 }).toBe(expected)

  test('should update props on locale change with same hash', async ({ browser }) => {
    await openPage(browser, next, '/about#hash')

    await browser.locator('#change-locale').click()

    await expectInPage(browser, 'window.location.pathname', '/fr/about')
    await expectInPage(browser, 'window.location.hash', '#hash')

    await expect(browser.locator('#router-locale')).toHaveText('fr')
    await expect(browser.locator('#props-locale')).toHaveText('fr')

    await browser.locator('#change-locale').click()

    await expectInPage(browser, 'window.location.pathname', '/about')
    await expectInPage(browser, 'window.location.hash', '#hash')

    await expect(browser.locator('#router-locale')).toHaveText('en')
    await expect(browser.locator('#props-locale')).toHaveText('en')
  })

  test('should update props on locale change with same hash (dynamic page)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/posts/a#hash')

    await browser.locator('#change-locale').click()

    await expectInPage(browser, 'window.location.pathname', '/fr/posts/a')
    await expectInPage(browser, 'window.location.hash', '#hash')

    // The URL can update before the component re-renders with the new locale
    // (observed with webpack production builds). Wait for the render to
    // reflect the new locale before asserting the remaining render state.
    await expect(browser.locator('#router-locale')).toHaveText('fr', { timeout: 3000 })
    await expect(browser.locator('#props-locale')).toHaveText('fr')

    await browser.locator('#change-locale').click()

    await expectInPage(browser, 'window.location.pathname', '/posts/a')
    await expectInPage(browser, 'window.location.hash', '#hash')

    await expect(browser.locator('#router-locale')).toHaveText('en', { timeout: 3000 })
    await expect(browser.locator('#props-locale')).toHaveText('en')
  })

  test('should trigger hash change events', async ({ browser }) => {
    await openPage(browser, next, '/about#hash')

    await expectInPage(browser, 'window.location.hash', '#hash')

    await browser.locator('#hash-change').click()

    await expectInPage(browser, 'window.hashChangeStart', 'yes')
    await expectInPage(browser, 'window.hashChangeComplete', 'yes')

    await expectInPage(browser, 'window.location.hash', '#newhash')
  })
})
