// Ported from test/e2e/app-dir/search-params-react-key/layout-params.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app dir - search params keys', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/search-params-react-key/layout-params.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should keep the React router instance the same when changing the search params', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    const searchParams = await browser.locator('#search-params').textContent()

    await browser.locator('#increment').click()
    await browser.locator('#increment').click()

    await browser.locator('#push').click()

    await expect(async () => {
      expect(await browser.locator('#search-params').textContent()).not.toBe(searchParams)
      expect(await browser.locator('#count').textContent()).toBe('2')
    }).toPass({ timeout: 30_000 })

    await browser.locator('#increment').click()
    await browser.locator('#increment').click()

    await browser.locator('#replace').click()

    await expect(async () => {
      expect(await browser.locator('#search-params').textContent()).not.toBe(searchParams)
      expect(await browser.locator('#count').textContent()).toBe('4')
    }).toPass({ timeout: 30_000 })
  })
})
