// Ported from test/e2e/worker-webpack5/worker-webpack5.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe(
  'Web Workers with webpack 5',
  {
    skip: process.env.IS_TURBOPACK_TEST
      ? 'Webpack-specific test, not needed for Turbopack'
      : false,
  },
  () => {
    const next = createNextApp({
      source: 'test/e2e/worker-webpack5/worker-webpack5.test.ts',
      setup: {
        dependencies: {
          faker: '5.5.3',
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should pass on both client and worker', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#web-status').waitFor()
      await expect(browser.locator('#web-status')).toHaveText(/PASS/i, { timeout: 3000 })
      await browser.locator('#worker-status').waitFor()
      await expect(browser.locator('#worker-status')).toHaveText(/PASS/i, { timeout: 3000 })
    })
  }
)
