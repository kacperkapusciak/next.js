// Ported from test/development/app-dir/server-navigation-error/server-navigation-error.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox } from '../../../../support/overlay.ts'

test.describe('server-navigation-error', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/server-navigation-error/server-navigation-error.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('pages router', () => {
    test('should error on navigation API redirect', async ({ browser }) => {
      await openPage(browser, next, '/pages/redirect')

      await expectRedbox(
        browser,
        `
       {
         "description": "Next.js navigation API is not allowed to be used in Pages Router.",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "pages/pages/redirect.tsx (4:11) @ Page
       > 4 |   redirect('/')
           |           ^",
         "stack": [
           "Page pages/pages/redirect.tsx (4:11)",
         ],
       }
      `
      )
    })

    test('should error on navigation API notFound', async ({ browser }) => {
      await openPage(browser, next, '/pages/not-found')

      await expectRedbox(
        browser,
        `
       {
         "description": "Next.js navigation API is not allowed to be used in Pages Router.",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "pages/pages/not-found.tsx (4:11) @ Page
       > 4 |   notFound()
           |           ^",
         "stack": [
           "Page pages/pages/not-found.tsx (4:11)",
         ],
       }
      `
      )
    })
  })

  test.describe('middleware', () => {
    test('should error on navigation API redirect ', async ({ browser }) => {
      await openPage(browser, next, '/middleware/redirect')
      // FIXME: the first request to middleware error load didn't show the redbox, need one more reload
      await browser.reload()

      await expectRedbox(
        browser,
        `
       {
         "description": "Next.js navigation API is not allowed to be used in Middleware.",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "middleware.ts (8:13) @ middleware
       >  8 |     redirect('/')
            |             ^",
         "stack": [
           "middleware middleware.ts (8:13)",
         ],
       }
      `
      )
    })

    test('should error on navigation API not-found', async ({ browser }) => {
      await openPage(browser, next, '/middleware/not-found')

      await expectRedbox(
        browser,
        `
       {
         "description": "Next.js navigation API is not allowed to be used in Middleware.",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "middleware.ts (6:13) @ middleware
       > 6 |     notFound()
           |             ^",
         "stack": [
           "middleware middleware.ts (6:13)",
         ],
       }
      `
      )
    })
  })
})
