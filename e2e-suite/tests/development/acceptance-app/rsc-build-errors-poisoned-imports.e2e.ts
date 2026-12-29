// Ported from test/development/acceptance-app/rsc-build-errors-poisoned-imports.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { isTurbopack } from '../../../support/next-app.ts'
import { createSandbox, expectInlineSnapshot } from '../../../support/overlay.ts'
import { runRscBuildErrorsTests } from './rsc-build-errors.util.ts'

runRscBuildErrorsTests(
  'test/development/acceptance-app/rsc-build-errors-poisoned-imports.test.ts',
  (next) => {
    test('should allow to use and handle rsc poisoning client-only', async ({ browser }) => {
      await using sandbox = await createSandbox(
        browser,
        next,
        undefined,
        '/server-with-errors/client-only-in-server'
      )
      const { session } = sandbox
      const file = 'app/server-with-errors/client-only-in-server/client-only-lib.js'
      const content = await next.call<string>('readFile', file)
      const uncomment = content.replace("// import 'client-only'", "import 'client-only'")
      await session.write(file, uncomment)

      await session.waitForRedbox()
      if (isTurbopack) {
        // TODO: fix the issue ordering.
        // turbopack emits the resolve issue first instead of the transform issue.
        await expectInlineSnapshot(
          await session.getRedboxSource(),
          `
       "./app/server-with-errors/client-only-in-server/client-only-lib.js (1:1)
       Error: You're importing a component that imports client-only. It only works in a Client Component but none of its parents are marked with "use client", so they're Server Components by default.
           Learn more: https://nextjs.org/docs/app/building-your-application/rendering
       > 1 | import 'client-only'
           | ^^^^^^^^^^^^^^^^^^^^
         2 |
         3 | export default function ClientOnlyLib() {
         4 |   return 'client-only-lib'

       Ecmascript file had an error

       Import trace:
         Server Component:
           ./app/server-with-errors/client-only-in-server/client-only-lib.js
           ./app/server-with-errors/client-only-in-server/page.js"
      `
        )
      } else {
        expect(await session.getRedboxSource()).toContain(
          `You're importing a component that imports client-only. It only works in a Client Component but none of its parents are marked with "use client", so they're Server Components by default.`
        )
      }
    })

    test('should allow to use and handle rsc poisoning server-only', async ({ browser }) => {
      await using sandbox = await createSandbox(
        browser,
        next,
        undefined,
        '/client-with-errors/server-only-in-client'
      )
      const { session } = sandbox
      const file = 'app/client-with-errors/server-only-in-client/server-only-lib.js'
      const content = await next.call<string>('readFile', file)
      const uncomment = content.replace("// import 'server-only'", "import 'server-only'")

      await session.write(file, uncomment)

      await session.waitForRedbox()
      expect(await session.getRedboxSource()).toContain(
        `You're importing a module that depends on "server-only" into a React Client Component module. This API is only available in Server Components but one of its parents is marked with "use client", so this module is also a Client Component.`
      )
    })

    test('should error when catchError from next/error is used in a server component', async ({
      browser,
    }) => {
      await using sandbox = await createSandbox(
        browser,
        next,
        new Map([
          [
            'app/page.js',
            outdent`
            import { catchError } from 'next/error'

            export default function Page() {
              return 'Hello world'
            }
          `,
          ],
        ])
      )

      const { session } = sandbox
      await session.waitForRedbox()
      expect(await session.getRedboxSource()).toContain(
        'You\'re importing a module that depends on `catchError` into a React Server Component module. This API is only available in Client Components. To fix, mark the file (or its parent) with the `"use client"` directive.'
      )
    })
  }
)
