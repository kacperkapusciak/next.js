// Ported from test/development/app-dir/dynamic-error-trace/index.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox } from '../../../../support/overlay.ts'

test.describe('app dir - dynamic error trace', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/dynamic-error-trace/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should show the error trace', async ({ browser }) => {
    await openPage(browser, next, '/')

    // TODO(veil): Where is the stackframe for app/page.js?
    await expectRedbox(
      browser,
      `
     {
       "description": "Route / with \`dynamic = "error"\` couldn't be rendered statically because it used \`headers()\`. See more info here: https://nextjs.org/docs/app/building-your-application/rendering/static-and-dynamic#dynamic-rendering",
       "environmentLabel": "Server",
       "label": "Runtime Error",
       "source": "app/lib.js (4:13) @ Foo
     > 4 |   useHeaders()
         |             ^",
       "stack": [
         "Foo app/lib.js (4:13)",
       ],
     }
    `
    )
  })
})
