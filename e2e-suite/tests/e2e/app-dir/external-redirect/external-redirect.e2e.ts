// Ported from test/e2e/app-dir/external-redirect/external-redirect.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('external-redirect', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/external-redirect/external-redirect.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('regression: Server Action triggered from onClick redirects to external URL', async ({
    browser,
  }) => {
    // Intercept the request to the external page and mock the response.
    await browser.route(/localhost:9292/, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!DOCTYPE html><html><body>External page</body></html>',
      })
    )
    await openPage(browser, next, '/')
    await browser.locator('#external-redirect-from-action-on-click').first().click()
    await browser.waitForURL('http://localhost:9292/')
    expect(await browser.evaluate(() => document.body.innerHTML)).toBe('External page')
  })
})
