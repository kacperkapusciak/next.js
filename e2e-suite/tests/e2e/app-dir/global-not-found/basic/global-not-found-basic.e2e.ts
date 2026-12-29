// Ported from test/e2e/app-dir/global-not-found/basic/global-not-found-basic.test.ts
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('global-not-found - basic', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/global-not-found/basic/global-not-found-basic.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render global-not-found for 404', async ({ browser }) => {
    await openPage(browser, next, '/does-not-exist')
    if (next.isNextDev) {
      // `waitForNoRedbox` gives the redbox 5 s to appear.
      await setTimeout(5_000)
      expect(
        await browser
          .locator('nextjs-portal [aria-labelledby="nextjs__container_errors_label"]')
          .isVisible()
      ).toBe(false)
    }

    await expect(browser.locator('#global-error-title')).toHaveText('global-not-found')
    await expect(browser.locator('html')).toHaveAttribute('data-global-not-found', 'true')
  })

  test('should ssr global-not-found for 404', async () => {
    const $ = cheerio.load(await (await fetch(next.url + '/does-not-exist')).text())
    const errorTitle = $('#global-error-title').text()
    expect(errorTitle).toBe('global-not-found')
    const notFoundHtmlProp = $('html').attr('data-global-not-found')
    expect(notFoundHtmlProp).toBe('true')
  })

  test('should navigate from global-not-found to the app root layout', async ({ browser }) => {
    await openPage(browser, next, '/does-not-exist')

    await browser.locator('a[href="/"]').click()

    await expect(browser.locator('p').first()).toHaveText('hello world')
    await expect(browser.locator('html')).toHaveAttribute('lang', 'en')
    expect(await browser.locator('html').getAttribute('data-global-not-found')).toBeNull()
  })

  test('should render not-found boundary when calling notFound() in a page', async ({
    browser,
  }) => {
    await openPage(browser, next, '/call-not-found')
    // Still using the root layout
    expect(await browser.locator('html').getAttribute('data-global-not-found')).toBeNull()
    await expect(browser.locator('html')).toHaveAttribute('lang', 'en')

    // There's no not-found boundary in the root layout, show the default not-found.js
    // `toHaveText` collapses the newline, so read `innerText` itself.
    await expect
      .poll(() => browser.evaluate<string>('document.body.innerText'))
      .toBe('404\nThis page could not be found.')
  })
})
