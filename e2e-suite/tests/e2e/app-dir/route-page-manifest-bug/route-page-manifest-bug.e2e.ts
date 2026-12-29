// Ported from test/e2e/app-dir/route-page-manifest-bug/route-page-manifest-bug.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const expectRouteHandlerBody = (browser: Browser) =>
  expect
    .poll(() => browser.evaluate<string>('document.body.textContent'), { timeout: 30_000 })
    .toBe('{"url":"https://www.example.com"}')

test.describe('route-page-manifest-bug', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/route-page-manifest-bug/route-page-manifest-bug.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Recommended for tests that check HTML. Cheerio is a HTML parser that has a jQuery like API.
  test('should work when requesting route handler after page', async ({ browser }) => {
    const pageTitle = browser.locator('#page-title')

    await openPage(browser, next, '/')
    await expect(pageTitle).toHaveText('Page that would break')
    await browser.evaluate('window.location.href = "/abc"')
    await expectRouteHandlerBody(browser)
    await browser.reload()
    await expectRouteHandlerBody(browser)
    await browser.reload()
    await expectRouteHandlerBody(browser)
    await browser.reload()
    await expectRouteHandlerBody(browser)

    await browser.back()
    await pageTitle.waitFor({ timeout: 10_000 })
    await expect(pageTitle).toHaveText('Page that would break')
    await browser.reload()
    await pageTitle.waitFor({ timeout: 10_000 })
    await expect(pageTitle).toHaveText('Page that would break')
    await browser.reload()
    await pageTitle.waitFor({ timeout: 10_000 })
    await expect(pageTitle).toHaveText('Page that would break')
  })
})
