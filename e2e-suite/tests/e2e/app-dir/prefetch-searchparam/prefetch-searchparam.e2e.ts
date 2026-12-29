// Ported from test/e2e/app-dir/prefetch-searchparam/prefetch-searchparam.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('prefetch-searchparam', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/prefetch-searchparam/prefetch-searchparam.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should set prefetch cache properly on different search params', async ({ browser }) => {
    // load WITH search param
    await openPage(browser, next, '/?q=foo')
    await expect(browser.locator('p').first()).toHaveText('{"q":"foo"}')

    // navigate to different search param, should update the search param
    await browser.locator('[href="/?q=bar"]').click()
    await expect(browser.locator('p').first()).toHaveText('{"q":"bar"}', { timeout: 3000 })

    // navigate to home, should clear the searchParams value
    await browser.locator('[href="/"]').click()
    await expect(browser.locator('p').first()).toHaveText('{}', { timeout: 3000 })
  })
})
