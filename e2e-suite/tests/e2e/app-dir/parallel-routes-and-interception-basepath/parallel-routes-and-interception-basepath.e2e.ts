// Ported from test/e2e/app-dir/parallel-routes-and-interception-basepath/parallel-routes-and-interception-basepath.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('parallel-routes-and-interception-basepath', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/parallel-routes-and-interception-basepath/parallel-routes-and-interception-basepath.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should show parallel intercepted slot with basepath', async ({ browser }) => {
    await openPage(browser, next, '/base')
    await browser.locator('#link-to-nested').click()
    await expect(browser.locator('#home-page')).toHaveText('Home page')
    await expect(browser.locator('#nested-page-slot')).toHaveText('Nested Page Slot')
  })
  test('should show normal route via direct link with basepath when parallel intercepted slot exist', async ({
    browser,
  }) => {
    await openPage(browser, next, '/base/nested')
    await expect(browser.locator('#nested-page-full')).toHaveText('Nested Page Full')
  })
})
