// Ported from test/e2e/error-handler-not-found-req-url/error-handler-not-found-req-url.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('error-handler-not-found-req-url', () => {
  const next = createNextApp({
    source: 'test/e2e/error-handler-not-found-req-url/error-handler-not-found-req-url.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should log the correct request url and asPath for not found _error page', async ({
    browser,
  }) => {
    await openPage(browser, next, '/3')
    await expect(browser.locator('p').first()).toHaveText('reqUrl: /3, asPath: /3')
  })
})
