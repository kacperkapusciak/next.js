// Ported from test/e2e/app-dir/forbidden/basic/forbidden-basic.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('app dir - forbidden with customized boundary', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/forbidden/basic/forbidden-basic.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should match dynamic route forbidden boundary correctly', async ({ browser }) => {
    // `/dynamic` display works
    await openPage(browser, next, '/dynamic')
    await expect(browser.locator('main')).toHaveText('dynamic')

    // `/dynamic/403` calling forbidden() will match the same level forbidden boundary
    await openPage(browser, next, '/dynamic/403')
    await expect(browser.locator('#forbidden')).toHaveText('dynamic/[id] forbidden')

    await openPage(browser, next, '/dynamic/123')
    await expect(browser.locator('#page')).toHaveText('dynamic [id]')
  })

  test('should escalate forbidden to parent layout if no forbidden boundary present in current layer', async ({
    browser,
  }) => {
    await openPage(browser, next, '/dynamic-layout-without-forbidden')
    await expect(browser.locator('h1')).toHaveText('Dynamic with Layout')

    // no forbidden boundary in /dynamic-layout-without-forbidden, escalate to parent layout to render root forbidden
    await openPage(browser, next, '/dynamic-layout-without-forbidden/403')
    await expect(browser.locator('h1')).toHaveText('Root Forbidden')
  })
})
