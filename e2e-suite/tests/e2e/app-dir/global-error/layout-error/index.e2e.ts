// Ported from test/e2e/app-dir/global-error/layout-error/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { expectRedbox } from '../../../../../support/overlay.ts'

test.describe('app dir - global error - layout error', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/global-error/layout-error/index.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render global error for error in server components', async ({ browser }) => {
    await openPage(browser, next, '/')

    if (isNextDev) {
      await expectRedbox(
        browser,
        `
       {
         "description": "layout error",
         "environmentLabel": "Server",
         "label": "Runtime Error",
         "source": "app/layout.js (2:9) @ layout
       > 2 |   throw new Error('layout error')
           |         ^",
         "stack": [
           "layout app/layout.js (2:9)",
         ],
       }
      `
      )
    }

    await expect(browser.locator('h1').first()).toHaveText('Global Error')
    await expect(browser.locator('#error')).toHaveText(
      isNextDev
        ? 'Global error: layout error'
        : 'Global error: Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'
    )
    await expect(browser.locator('#digest')).toHaveText(/\w+/)
  })
})
