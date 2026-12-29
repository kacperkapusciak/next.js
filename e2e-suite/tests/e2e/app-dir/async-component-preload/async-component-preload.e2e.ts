// Ported from test/e2e/app-dir/async-component-preload/async-component-preload.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('async-component-preload', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/async-component-preload/async-component-preload.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should handle redirect in an async page', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#success')).toHaveText('Success', { timeout: 10_000 })
  })
})
