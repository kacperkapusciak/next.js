// Ported from test/e2e/app-dir/worker-module-url/worker-module-url.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('worker-module-url', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/worker-module-url/worker-module-url.test.ts',
    setup: {
      dependencies: {
        // Mirrors the conditional wildcard exports used by worker packages.
        'worker-package': 'file:./worker-package',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should create a worker from a bare module URL', async ({ browser }) => {
    await openPage(browser, next, '/')
    // In dev, the dev tools overlay adds a second button after the page's own.
    await browser.locator('button').first().click()

    await expect(browser.locator('#status')).toHaveText('ready', { timeout: 3000 })
  })
})
