// Ported from test/e2e/app-dir/actions-allowed-origins/app-action-allowed-origins.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-dir action allowed origins', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/actions-allowed-origins/app-action-allowed-origins.test.ts',
    setup: {
      files: fileRef('safe-origins'),
      dependencies: {
        'server-only': 'latest',
      },
      // An arbitrary & random port.
      forcedPort: 'random',
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should pass if localhost is set as a safe origin', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('button').first().click()

    await expect(browser.locator('#res')).toHaveText('hi', { timeout: 30_000 })
  })
})
