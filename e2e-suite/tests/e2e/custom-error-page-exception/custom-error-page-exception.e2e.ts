// Ported from test/e2e/custom-error-page-exception/custom-error-page-exception.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe(
  'Custom error page exception',
  { skip: 'TODO: re-enable with React 18' },
  () => {
    const next = createNextApp({
      source: 'test/e2e/custom-error-page-exception/custom-error-page-exception.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should handle errors from _error render', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#nav').click()

      await expect
        .poll(() => browser.evaluate<string>('document.documentElement.innerHTML'), {
          timeout: 3000,
        })
        .toMatch(/Application error: a client-side exception has occurred/)
    })
  }
)
