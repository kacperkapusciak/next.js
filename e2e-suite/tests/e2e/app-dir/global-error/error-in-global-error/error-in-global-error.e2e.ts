// Ported from test/e2e/app-dir/global-error/error-in-global-error/error-in-global-error.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { expectRedbox, overlay } from '../../../../../support/overlay.ts'

test.describe('app dir - global-error - error-in-global-error', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/global-error/error-in-global-error/error-in-global-error.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should be able to use nextjs navigation hook in global-error', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('h1').first()).toHaveText('Custom Global Error')

    if (isNextDev) {
      await overlay(browser).waitForRedbox()
      await expectRedbox(
        browser,
        `
       {
         "description": "error in page",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "app/page.js (7:11) @ Page.useEffect
       >  7 |     throw new Error('error in page')
            |           ^",
         "stack": [
           "Page.useEffect app/page.js (7:11)",
         ],
       }
      `
      )
    }
  })

  test('should render fallback UI when error occurs in global-error', async ({ browser }) => {
    await openPage(browser, next, '/?error-in-global-error=1')
    // When the custom global-error throws, it falls back to the default global-error
    // Client errors show "This page couldn\u2019t load"
    await expect(browser.locator('h1').first()).toHaveText('This page couldn\u2019t load')

    if (isNextDev) {
      await overlay(browser).waitForRedbox()
      await expectRedbox(
        browser,
        `
       [
         {
           "description": "error in global error",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "app/global-error.js (10:11) @ InnerGlobalError
       > 10 |     throw new Error('error in global error')
            |           ^",
           "stack": [
             "InnerGlobalError app/global-error.js (10:11)",
             "GlobalError app/global-error.js (26:7)",
           ],
         },
         {
           "description": "error in page",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "app/page.js (7:11) @ Page.useEffect
       >  7 |     throw new Error('error in page')
            |           ^",
           "stack": [
             "Page.useEffect app/page.js (7:11)",
           ],
         },
       ]
      `
      )
    }
  })
})
