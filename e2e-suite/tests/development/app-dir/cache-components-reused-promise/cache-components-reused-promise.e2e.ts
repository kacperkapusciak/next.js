// Ported from test/development/app-dir/cache-components-reused-promise/cache-components-reused-promise.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('cache-components-dev-warmup - reused promise', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/cache-components-reused-promise/cache-components-reused-promise.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('aborts dynamic promises when restarting the render', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#random')).toHaveText(/\d+\.\d+/)
  })
})
