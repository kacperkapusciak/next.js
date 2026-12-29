// Ported from test/development/app-dir/hook-function-names/hook-function-names.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectCollapsedRedbox, expectRedbox } from '../../../../support/overlay.ts'

test.describe('hook-function-names', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/hook-function-names/hook-function-names.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should show readable hook names in stacks', async ({ browser }) => {
    await openPage(browser, next, '/button')

    await browser.locator('button').first().click()

    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Kaputt!",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": "app/button/page.tsx (7:11) @ Button.useCallback[handleClick]
     >  7 |     throw new Error(message)
          |           ^",
       "stack": [
         "Button.useCallback[handleClick] app/button/page.tsx (7:11)",
         "button <anonymous>",
         "Button app/button/page.tsx (11:5)",
         "Page app/button/page.tsx (18:10)",
       ],
     }
    `
    )
  })

  test('should show readable hook names in stacks for default-exported components', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await expectRedbox(
      browser,
      `
     {
       "description": "error in useEffect",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": "app/page.tsx (7:11) @ Page.useEffect
     >  7 |     throw new Error('error in useEffect')
          |           ^",
       "stack": [
         "Page.useEffect app/page.tsx (7:11)",
       ],
     }
    `
    )
  })
})
