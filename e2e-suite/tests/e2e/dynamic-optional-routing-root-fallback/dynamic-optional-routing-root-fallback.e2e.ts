// Ported from test/e2e/dynamic-optional-routing-root-fallback/dynamic-optional-routing-root-fallback.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Dynamic Optional Routing Root Fallback', () => {
  const next = createNextApp({
    source:
      'test/e2e/dynamic-optional-routing-root-fallback/dynamic-optional-routing-root-fallback.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render optional catch-all top-level route with no segments', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#success').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#success')).toHaveText(/yay/, { timeout: 3000 })
  })

  test('should render optional catch-all top-level route with one segment', async ({ browser }) => {
    await openPage(browser, next, '/one')
    await browser.locator('#success').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#success')).toHaveText(/one/, { timeout: 3000 })
  })

  test('should render optional catch-all top-level route with two segments', async ({
    browser,
  }) => {
    await openPage(browser, next, '/one/two')
    await browser.locator('#success').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#success')).toHaveText(/one,two/, { timeout: 3000 })
  })
})
