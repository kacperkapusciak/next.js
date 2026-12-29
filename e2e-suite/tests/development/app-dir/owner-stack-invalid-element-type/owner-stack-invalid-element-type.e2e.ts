// Ported from test/development/app-dir/owner-stack-invalid-element-type/owner-stack-invalid-element-type.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox } from '../../../../support/overlay.ts'

test.describe('app-dir - owner-stack-invalid-element-type', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/owner-stack-invalid-element-type/owner-stack-invalid-element-type.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should catch invalid element from a browser only component', async ({ browser }) => {
    await openPage(browser, next, '/browser')

    await expectRedbox(
      browser,
      `
     {
       "description": "Element type is invalid: expected a string (for built-in components) or a class/function (for composite components) but got: object. You likely forgot to export your component from the file it's defined in, or you might have mixed up default and named imports.

     Check the render method of \`BrowserOnly\`.",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": "app/browser/browser-only.js (8:7) @ BrowserOnly
     >  8 |       <Foo />
          |       ^",
       "stack": [
         "BrowserOnly app/browser/browser-only.js (8:7)",
         "Inner app/browser/page.js (11:10)",
         "Page app/browser/page.js (15:10)",
       ],
     }
    `
    )
  })

  test('should catch invalid element from a rsc component', async ({ browser }) => {
    await openPage(browser, next, '/rsc')

    await expectRedbox(
      browser,
      `
     {
       "description": "Element type is invalid: expected a string (for built-in components) or a class/function (for composite components) but got: object. You likely forgot to export your component from the file it's defined in, or you might have mixed up default and named imports.

     Check the render method of \`Inner\`.",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": "app/rsc/page.js (5:10) @ Inner
     > 5 |   return <Foo />
         |          ^",
       "stack": [
         "Inner app/rsc/page.js (5:10)",
         "Page app/rsc/page.js (11:7)",
       ],
     }
    `
    )
  })

  test('should catch invalid element from on ssr client component', async ({ browser }) => {
    await openPage(browser, next, '/ssr')

    await expectRedbox(
      browser,
      `
     {
       "description": "Element type is invalid: expected a string (for built-in components) or a class/function (for composite components) but got: object. You likely forgot to export your component from the file it's defined in, or you might have mixed up default and named imports.

     Check the render method of \`Inner\`.",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": "app/ssr/page.js (7:10) @ Inner
     >  7 |   return <Foo />
          |          ^",
       "stack": [
         "Inner app/ssr/page.js (7:10)",
         "Page app/ssr/page.js (13:7)",
       ],
     }
    `
    )
  })
})
