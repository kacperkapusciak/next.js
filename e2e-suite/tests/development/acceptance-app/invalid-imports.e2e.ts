// Ported from test/development/acceptance-app/invalid-imports.test.ts
import { test } from '@e2e-dev/web'
import { outdent } from 'outdent'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { createSandbox, expectInlineSnapshot } from '../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('Error Overlay invalid imports', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/invalid-imports.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      dependencies: {
        'server-only': 'latest',
        'client-only': 'latest',
      },
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should show error when using styled-jsx in server component', async ({ browser }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'app/comp1.js',
          outdent`
            import { Comp2 } from './comp2'

            export function Comp1() {
              return <Comp2 />
            }
          `,
        ],
        [
          'app/comp2.js',
          outdent`
            export function Comp2() {
              return (
                <div>
                  <style jsx>{\`
                    p {
                      color: red;
                    }
                  \`}</style>
                </div>
              )
            }
          `,
        ],
        [
          'app/page.js',
          outdent`
            'use client'
            import { Comp1 } from './comp1'

            export default function Page() {
              return <Comp1 />
            }
          `,
        ],
      ])
    )
    const { session } = sandbox
    const pageFile = 'app/page.js'
    const content = await next.call<string>('readFile', pageFile)
    const withoutUseClient = content.replace("'use client'", '')
    await session.patch(pageFile, withoutUseClient)

    await session.waitForRedbox()
    if (isTurbopack) {
      await expectInlineSnapshot(
        await session.getRedboxSource(),
        `
       "./app/comp2.js
       Error: 'styled-jsx' cannot be imported from a Server Component module
       It only works in a Client Component but none of its parents are marked with 'use client', so they're Server Components by default.

       Import trace:
         Server Component:
           ./app/comp2.js
           ./app/comp1.js
           ./app/page.js"
      `
      )
    } else if (isRspack) {
      await expectInlineSnapshot(
        await session.getRedboxSource(),
        `
       "./app/comp2.js
         × 'client-only' cannot be imported from a Server Component module. It should only be used from a Client Component.
         │ 
         │ The error was caused by using 'styled-jsx' in './app/comp2.js'. It only works in a Client Component but none of its parents are marked with "use client", so they're Server Components by default.
         │ 
         │ Import trace for requested module:
       │   ./app/comp2.js
       │   ./app/comp1.js
       │   ./app/page.js"
      `
      )
    } else {
      await expectInlineSnapshot(
        await session.getRedboxSource(),
        `
              "./app/comp2.js
              'client-only' cannot be imported from a Server Component module. It should only be used from a Client Component.

              The error was caused by using 'styled-jsx' in './app/comp2.js'. It only works in a Client Component but none of its parents are marked with "use client", so they're Server Components by default.

              Import trace for requested module:
              ./app/comp2.js
              ./app/comp1.js
              ./app/page.js"
          `
      )
    }
  })

  test('should show error when require-ing client-only in server component', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'app/foo.js',
          outdent`
            require("client-only")
          `,
        ],
        [
          'app/page.js',
          outdent`
            'use client'
            import './foo'

            export default function Page() {
              return "Hello"
            }
          `,
        ],
      ])
    )
    const { session } = sandbox
    const pageFile = 'app/page.js'
    const content = await next.call<string>('readFile', pageFile)
    const withoutUseClient = content.replace("'use client'", '')
    await session.patch(pageFile, withoutUseClient)

    await session.waitForRedbox()
    if (isTurbopack) {
      await expectInlineSnapshot(
        await session.getRedboxSource(),
        `
       "./app/foo.js (1:1)
       Error: 'client-only' cannot be imported from a Server Component module
       > 1 | require("client-only")
           | ^^^^^^^^^^^^^^^^^^^^^^

       It should only be used from a Client Component.

       Import trace:
         Server Component:
           ./app/foo.js
           ./app/page.js"
      `
      )
    } else if (isRspack) {
      await expectInlineSnapshot(
        await session.getRedboxSource(),
        `
       "./app/foo.js
         × 'client-only' cannot be imported from a Server Component module. It should only be used from a Client Component.
         │ 
         │ The error was caused by importing 'next/dist/compiled/client-only/error.js' in './app/foo.js'.
         │ 
         │ Import trace for requested module:
       │   ./app/foo.js
       │   ./app/page.js"
      `
      )
    } else {
      await expectInlineSnapshot(
        await session.getRedboxSource(),
        `
       "./app/foo.js
       'client-only' cannot be imported from a Server Component module. It should only be used from a Client Component.

       The error was caused by importing 'next/dist/compiled/client-only/error.js' in './app/foo.js'.

       Import trace for requested module:
       ./app/foo.js
       ./app/page.js"
      `
      )
    }
  })

  test('should show error when external package imports client-only in server component', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'node_modules/client-only-package/index.js',
          outdent`
            require("client-only")
          `,
        ],
        [
          'node_modules/client-only-package/package.json',
          outdent`
            {
              "name": "client-only-package",
              "main": "index.js"
            }
          `,
        ],
        [
          'app/comp1.js',
          outdent`
            import { Comp2 } from './comp2'

            export function Comp1() {
              return <Comp2 />
            }
          `,
        ],
        [
          'app/comp2.js',
          outdent`
            import "client-only-package"
            export function Comp2() {
              return (
                <div>Hello world</div>
              )
            }
          `,
        ],
        [
          'app/page.js',
          outdent`
            'use client'
            import { Comp1 } from './comp1'

            export default function Page() {
              return <Comp1 />
            }
          `,
        ],
      ])
    )
    const { session } = sandbox
    const pageFile = 'app/page.js'
    const content = await next.call<string>('readFile', pageFile)
    const withoutUseClient = content.replace("'use client'", '')
    await session.patch(pageFile, withoutUseClient)

    await session.waitForRedbox()
    if (isTurbopack) {
      await expectInlineSnapshot(
        await session.getRedboxSource(),
        `
       "./node_modules/client-only-package/index.js (1:1)
       Error: 'client-only' cannot be imported from a Server Component module
       > 1 | require("client-only")
           | ^^^^^^^^^^^^^^^^^^^^^^

       It should only be used from a Client Component.

       Import trace:
         Server Component:
           ./node_modules/client-only-package/index.js
           ./app/comp2.js
           ./app/comp1.js
           ./app/page.js"
      `
      )
    } else if (isRspack) {
      await expectInlineSnapshot(
        await session.getRedboxSource(),
        `
       "./app/comp2.js
         × 'client-only' cannot be imported from a Server Component module. It should only be used from a Client Component.
         │ 
         │ The error was caused by importing 'client-only-package/index.js' in './app/comp2.js'.
         │ 
         │ Import trace for requested module:
       │   ./app/comp2.js
       │   ./app/comp1.js
       │   ./app/page.js"
      `
      )
    } else {
      await expectInlineSnapshot(
        await session.getRedboxSource(),
        `
        "./app/comp2.js
        'client-only' cannot be imported from a Server Component module. It should only be used from a Client Component.

        The error was caused by importing 'client-only-package/index.js' in './app/comp2.js'.

        Import trace for requested module:
        ./app/comp2.js
        ./app/comp1.js
        ./app/page.js"
      `
      )
    }
  })

  test('should show error when external package imports server-only in client component', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'node_modules/server-only-package/index.js',
          outdent`
            require("server-only")
          `,
        ],
        [
          'node_modules/server-only-package/package.json',
          outdent`
            {
              "name": "server-only-package",
              "main": "index.js"
            }
          `,
        ],
        [
          'app/comp1.js',
          outdent`
            import { Comp2 } from './comp2'

            export function Comp1() {
              return <Comp2 />
            }
          `,
        ],
        [
          'app/comp2.js',
          outdent`
            import 'server-only-package'
            export function Comp2() {
              return (
                <div>Hello world</div>
              )
            }
          `,
        ],
        [
          'app/page.js',
          outdent`
            import { Comp1 } from './comp1'

            export default function Page() {
              return <Comp1 />
            }
          `,
        ],
      ])
    )
    const { session } = sandbox
    const file = 'app/page.js'
    const content = await next.call<string>('readFile', file)
    await session.patch(file, "'use client'\n" + content)

    await session.waitForRedbox()
    if (isTurbopack) {
      await expectInlineSnapshot(
        await session.getRedboxSource(),
        `
       "./node_modules/server-only-package/index.js (1:1)
       Error: 'server-only' cannot be imported from a Client Component module
       > 1 | require("server-only")
           | ^^^^^^^^^^^^^^^^^^^^^^

       It should only be used from a Server Component.

       Import traces:
         Client Component Browser:
           ./node_modules/server-only-package/index.js [Client Component Browser]
           ./app/comp2.js [Client Component Browser]
           ./app/comp1.js [Client Component Browser]
           ./app/page.js [Client Component Browser]
           ./app/page.js [Server Component]

         Client Component SSR:
           ./node_modules/server-only-package/index.js [Client Component SSR]
           ./app/comp2.js [Client Component SSR]
           ./app/comp1.js [Client Component SSR]
           ./app/page.js [Client Component SSR]
           ./app/page.js [Server Component]"
      `
      )
    } else if (isRspack) {
      await expectInlineSnapshot(
        await session.getRedboxSource(),
        `
       "./app/comp2.js
         × 'server-only' cannot be imported from a Client Component module. It should only be used from a Server Component.
         │ 
         │ The error was caused by importing 'server-only-package/index.js' in './app/comp2.js'.
         │ 
         │ Import trace for requested module:
       │   ./app/comp2.js
       │   ./app/comp1.js
       │   ./app/page.js"
      `
      )
    } else {
      await expectInlineSnapshot(
        await session.getRedboxSource(),
        `
        "./app/comp2.js
        'server-only' cannot be imported from a Client Component module. It should only be used from a Server Component.

        The error was caused by importing 'server-only-package/index.js' in './app/comp2.js'.

        Import trace for requested module:
        ./app/comp2.js
        ./app/comp1.js
        ./app/page.js"
      `
      )
    }
  })
})
