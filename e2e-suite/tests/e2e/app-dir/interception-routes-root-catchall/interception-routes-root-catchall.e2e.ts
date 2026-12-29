// Ported from test/e2e/app-dir/interception-routes-root-catchall/interception-routes-root-catchall.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('interception-routes-root-catchall', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/interception-routes-root-catchall/interception-routes-root-catchall.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should support having a root catch-all and a catch-all in a parallel route group', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.locator('[href="/items/1"]').click()

    // this triggers the /items route interception handling
    await expect(browser.locator('#slot')).toHaveText(/Intercepted Modal Page. Id: 1/, {
      timeout: 30_000,
    })
    await browser.reload()

    // no longer intercepted, using the page
    await expect(browser.locator('#slot')).toHaveText(/default @modal/, { timeout: 30_000 })
    await expect(browser.locator('#children')).toHaveText(/Regular Item Page. Id: 1/, {
      timeout: 30_000,
    })
  })

  test('should handle non-intercepted catch-all pages', async ({ browser }) => {
    await openPage(browser, next, '/')

    // there's no explicit page for /foobar. This will trigger the catchall [...slug] page
    await browser.locator('[href="/foobar"]').click()
    await expect(browser.locator('#slot')).toHaveText(/default @modal/, { timeout: 30_000 })
    await expect(browser.locator('#children')).toHaveText(/Root Catch-All Page/, {
      timeout: 30_000,
    })
  })
})
