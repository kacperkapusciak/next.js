// Ported from test/e2e/app-dir/global-not-found/not-present/not-present.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

// `toHaveText` collapses the line break that the first test checks.
const bodyText = (browser: Browser) => browser.evaluate(() => document.body.innerText)

// TODO(global-not-found): remove this test when the feature is stable
test.describe('global-not-found - not-present', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/global-not-found/not-present/not-present.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render default 404 when global-not-found is not defined but enabled', async ({
    browser,
  }) => {
    await openPage(browser, next, '/does-not-exist')
    await expect.poll(() => bodyText(browser)).toBe('404\nThis page could not be found.')
  })

  test('should render custom not-found.js boundary when global-not-found is not defined but enabled', async ({
    browser,
  }) => {
    await openPage(browser, next, '/call-not-found')
    // Render the root layout
    await expect(browser.locator('html')).toHaveAttribute('lang', 'en')
    // Render the not-found.js boundary
    await expect.poll(() => bodyText(browser)).toBe('not-found.js')
  })
})
