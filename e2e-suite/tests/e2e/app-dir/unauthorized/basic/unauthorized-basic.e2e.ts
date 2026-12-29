// Ported from test/e2e/app-dir/unauthorized/basic/unauthorized-basic.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('app dir - unauthorized - basic', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/unauthorized/basic/unauthorized-basic.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should match dynamic route unauthorized boundary correctly', async ({ browser }) => {
    // `/dynamic` display works
    await openPage(browser, next, '/dynamic')
    await expect(browser.locator('main')).toHaveText('dynamic')

    // `/dynamic/401` calling unauthorized() will match the same level unauthorized boundary
    await openPage(browser, next, '/dynamic/401')
    await expect(browser.locator('#unauthorized')).toHaveText('dynamic/[id] unauthorized')

    await openPage(browser, next, '/dynamic/123')
    await expect(browser.locator('#page')).toHaveText('dynamic [id]')
  })

  test('should escalate unauthorized to parent layout if no unauthorized boundary present in current layer', async ({
    browser,
  }) => {
    await openPage(browser, next, '/dynamic-layout-without-unauthorized')
    await expect(browser.locator('h1').first()).toHaveText('Dynamic with Layout')

    // no unauthorized boundary in /dynamic-layout-without-unauthorized, escalate to parent layout to render root unauthorized
    await openPage(browser, next, '/dynamic-layout-without-unauthorized/401')
    await expect(browser.locator('h1').first()).toHaveText('Root Unauthorized')
  })
})
