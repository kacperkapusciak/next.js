// Ported from test/e2e/app-dir/taint/process-taint.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const GENERIC_RSC_ERROR =
  'Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'

test.describe('app dir - taint', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/taint/process-taint.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should error when passing process env to client component', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#error-component')).toHaveText(
      next.isNextDev
        ? 'Do not pass process.env to Client Components since it will leak sensitive data'
        : GENERIC_RSC_ERROR,
      { timeout: 10_000 }
    )
  })
})
