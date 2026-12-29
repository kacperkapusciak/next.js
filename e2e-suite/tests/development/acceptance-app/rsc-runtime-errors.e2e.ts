// Ported from test/development/acceptance-app/rsc-runtime-errors.test.ts
import { test } from '@e2e-dev/web'
import { outdent } from 'outdent'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectRedbox } from '../../../support/overlay.ts'

test.describe('Error overlay - RSC runtime errors', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/rsc-runtime-errors.test.ts',
    setup: { files: fileRef('fixtures/rsc-runtime-errors') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should show runtime errors if invalid client API from node_modules is executed', async ({
    browser,
  }) => {
    await next.patchFile(
      'app/server/page.js',
      outdent`
      import { callClientApi } from 'client-package'
      export default function Page() {
        callClientApi()
        return 'page'
      }
    `
    )

    await openPage(browser, next, '/server')

    await expectRedbox(
      browser,
      `
     {
       "description": "useState only works in Client Components. Add the "use client" directive at the top of the file to use it. Read more: https://nextjs.org/docs/messages/react-client-hook-in-server-component",
       "environmentLabel": "Server",
       "label": "Runtime TypeError",
       "source": "app/server/page.js (3:16) @ Page
     > 3 |   callClientApi()
         |                ^",
       "stack": [
         "Page app/server/page.js (3:16)",
       ],
     }
    `
    )
  })

  test('should show runtime errors if invalid server API from node_modules is executed', async ({
    browser,
  }) => {
    await next.patchFile(
      'app/client/page.js',
      outdent`
      'use client'
      import { callServerApi } from 'server-package'
      export default function Page() {
        callServerApi()
        return 'page'
      }
    `
    )

    await openPage(browser, next, '/client')

    await expectRedbox(
      browser,
      `
     {
       "description": "\`cookies\` was called outside a request scope. Read more: https://nextjs.org/docs/messages/next-dynamic-api-wrong-context",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": "app/client/page.js (4:16) @ Page
     > 4 |   callServerApi()
         |                ^",
       "stack": [
         "Page app/client/page.js (4:16)",
       ],
     }
    `
    )
  })

  test('should show source code for jsx errors from server component', async ({ browser }) => {
    await next.patchFile(
      'app/server/page.js',
      outdent`
        export default function Page() {
          return <div>{alert('warn')}</div>
        }
      `
    )

    await openPage(browser, next, '/server')

    await expectRedbox(
      browser,
      `
     {
       "description": "alert is not defined",
       "environmentLabel": "Server",
       "label": "Runtime ReferenceError",
       "source": "app/server/page.js (2:16) @ Page
     > 2 |   return <div>{alert('warn')}</div>
         |                ^",
       "stack": [
         "Page app/server/page.js (2:16)",
       ],
     }
    `
    )
  })
})
