// Ported from test/e2e/app-dir/app-fetch-deduping-errors/app-fetch-deduping-errors.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-fetch-errors', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-fetch-deduping-errors/app-fetch-deduping-errors.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should still successfully render when a fetch request that acquires a cache lock errors', async ({
    browser,
  }) => {
    await openPage(browser, next, '/1')

    await expect(browser.locator('body')).toHaveText('Hello World 1')
  })

  test('should release the cache lock when a fetch URL cannot be parsed', async ({ browser }) => {
    await openPage(browser, next, '/a')
    await expect(browser.locator('body')).toHaveText('fallback')

    await openPage(browser, next, '/b')
    await expect(browser.locator('body')).toHaveText('fallback')
  })
})
