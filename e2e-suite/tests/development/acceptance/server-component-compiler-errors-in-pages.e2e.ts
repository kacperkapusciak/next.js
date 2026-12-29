// Ported from test/development/acceptance/server-component-compiler-errors-in-pages.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { createSandbox, expectInlineSnapshot } from '../../../support/overlay.ts'
import { initialFiles } from './server-component-compiler-errors-in-pages.util.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('Error Overlay for server components compiler errors in pages', () => {
  const next = createNextApp({
    source: 'test/development/acceptance/server-component-compiler-errors-in-pages.test.ts',
    setup: {
      files: {},
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test("importing 'next/headers' in pages", async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next, initialFiles)
    const { session } = sandbox

    await session.patch(
      'components/Comp.js',
      outdent`
        import { cookies } from 'next/headers'

        export default function Page() {
          return <p>hello world</p>
        }
      `
    )

    await session.waitForRedbox()
    expect(await session.getRedboxSource()).toMatch(
      /This API is only available in Server Components/
    )

    if (isTurbopack) {
      await expectInlineSnapshot(
        await next.call<string>('normalizeTestDirContent', await session.getRedboxSource()),
        `
       "./components/Comp.js (1:1)
       Error: You're importing a module that depends on "next/headers". This API is only available in Server Components in the App Router, but you are using it in the Pages Router.
           Learn more: https://nextjs.org/docs/app/building-your-application/rendering/server-components
       > 1 | import { cookies } from 'next/headers'
           | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
         2 |
         3 | export default function Page() {
         4 |   return <p>hello world</p>

       Ecmascript file had an error

       Import traces:
         Browser:
           ./components/Comp.js
           ./pages/index.js

         SSR:
           ./components/Comp.js
           ./pages/index.js"
      `
      )
    } else if (isRspack) {
      await expectInlineSnapshot(
        takeUpToString(
          await next.call<string>('normalizeTestDirContent', await session.getRedboxSource()),
          '----'
        ),
        `
       "./components/Comp.js
         ╰─▶   × Error:   x You're importing a module that depends on "next/headers". This API is only available in Server Components in the App Router, but you are using it in the Pages Router.
               │   | Learn more: https://nextjs.org/docs/app/building-your-application/rendering/server-components
               │   |
               │
               │    ,-[1:1]
               │  1 | import { cookies } from 'next/headers'
               │    : ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
               │  2 |
               │  3 | export default function Page() {
               │  4 |   return <p>hello world</p>
               │    \`----"
      `
      )
    } else {
      await expectInlineSnapshot(
        await next.call<string>('normalizeTestDirContent', await session.getRedboxSource()),
        `
       "./components/Comp.js
       Error:   x You're importing a module that depends on "next/headers". This API is only available in Server Components in the App Router, but you are using it in the Pages Router.
         | Learn more: https://nextjs.org/docs/app/building-your-application/rendering/server-components
         |

          ,-[1:1]
        1 | import { cookies } from 'next/headers'
          : ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
        2 | 
        3 | export default function Page() {
        4 |   return <p>hello world</p>
          \`----

       Import trace for requested module:
       ./components/Comp.js
       ./pages/index.js"
      `
      )
    }
  })

  test("importing 'server-only' in pages", async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next, initialFiles)
    const { session } = sandbox

    await next.patchFile(
      'components/Comp.js',
      outdent`
        import 'server-only'

        export default function Page() {
          return 'hello world'
        }
      `
    )

    await session.waitForRedbox()
    expect(await session.getRedboxSource()).toMatch(
      /This API is only available in Server Components/
    )

    if (isTurbopack) {
      await expectInlineSnapshot(
        await next.call<string>('normalizeTestDirContent', await session.getRedboxSource()),
        `
       "./components/Comp.js (1:1)
       Error: You're importing a module that depends on "server-only". This API is only available in Server Components in the App Router, but you are using it in the Pages Router.
           Learn more: https://nextjs.org/docs/app/building-your-application/rendering/server-components
       > 1 | import 'server-only'
           | ^^^^^^^^^^^^^^^^^^^^
         2 |
         3 | export default function Page() {
         4 |   return 'hello world'

       Ecmascript file had an error

       Import traces:
         Browser:
           ./components/Comp.js
           ./pages/index.js

         SSR:
           ./components/Comp.js
           ./pages/index.js"
      `
      )
    } else if (isRspack) {
      await expectInlineSnapshot(
        takeUpToString(
          await next.call<string>('normalizeTestDirContent', await session.getRedboxSource()),
          '----'
        ),
        `
       "./components/Comp.js
         ╰─▶   × Error:   x You're importing a module that depends on "server-only". This API is only available in Server Components in the App Router, but you are using it in the Pages Router.
               │   | Learn more: https://nextjs.org/docs/app/building-your-application/rendering/server-components
               │   |
               │
               │    ,-[1:1]
               │  1 | import 'server-only'
               │    : ^^^^^^^^^^^^^^^^^^^^
               │  2 |
               │  3 | export default function Page() {
               │  4 |   return 'hello world'
               │    \`----"
      `
      )
    } else {
      await expectInlineSnapshot(
        takeUpToString(
          await next.call<string>('normalizeTestDirContent', await session.getRedboxSource()),
          'Import trace for requested module:'
        ),
        `
       "./components/Comp.js
       Error:   x You're importing a module that depends on "server-only". This API is only available in Server Components in the App Router, but you are using it in the Pages Router.
         | Learn more: https://nextjs.org/docs/app/building-your-application/rendering/server-components
         |

          ,-[1:1]
        1 | import 'server-only'
          : ^^^^^^^^^^^^^^^^^^^^
        2 | 
        3 | export default function Page() {
        4 |   return 'hello world'
          \`----

       Import trace for requested module:"
      `
      )
    }
  })

  test("importing after from 'next/server' in pages", async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next, initialFiles)
    const { session } = sandbox

    await next.patchFile(
      'components/Comp.js',
      outdent`
        import { after } from 'next/server'

        export default function Page() {
          return 'hello world'
        }
      `
    )

    await session.waitForRedbox()
    expect(await session.getRedboxSource()).toMatch(
      /This API is only available in Server Components/
    )

    if (isTurbopack) {
      await expectInlineSnapshot(
        await next.call<string>('normalizeTestDirContent', await session.getRedboxSource()),
        `
       "./components/Comp.js (1:10)
       Error: You're importing a module that depends on "after". This API is only available in Server Components in the App Router, but you are using it in the Pages Router.
           Learn more: https://nextjs.org/docs/app/building-your-application/rendering/server-components
       > 1 | import { after } from 'next/server'
           |          ^^^^^
         2 |
         3 | export default function Page() {
         4 |   return 'hello world'

       Ecmascript file had an error

       Import traces:
         Browser:
           ./components/Comp.js
           ./pages/index.js

         SSR:
           ./components/Comp.js
           ./pages/index.js"
      `
      )
    } else if (isRspack) {
      await expectInlineSnapshot(
        takeUpToString(
          await next.call<string>('normalizeTestDirContent', await session.getRedboxSource()),
          '----'
        ),
        `
       "./components/Comp.js
         ╰─▶   × Error:   x You're importing a module that depends on "after". This API is only available in Server Components in the App Router, but you are using it in the Pages Router.
               │   | Learn more: https://nextjs.org/docs/app/building-your-application/rendering/server-components
               │   |
               │
               │    ,-[1:1]
               │  1 | import { after } from 'next/server'
               │    :          ^^^^^
               │  2 |
               │  3 | export default function Page() {
               │  4 |   return 'hello world'
               │    \`----"
      `
      )
    } else {
      await expectInlineSnapshot(
        takeUpToString(
          await next.call<string>('normalizeTestDirContent', await session.getRedboxSource()),
          'Import trace for requested module:'
        ),
        `
       "./components/Comp.js
       Error:   x You're importing a module that depends on "after". This API is only available in Server Components in the App Router, but you are using it in the Pages Router.
         | Learn more: https://nextjs.org/docs/app/building-your-application/rendering/server-components
         |

          ,-[1:1]
        1 | import { after } from 'next/server'
          :          ^^^^^
        2 | 
        3 | export default function Page() {
        4 |   return 'hello world'
          \`----

       Import trace for requested module:"
      `
      )
    }
  })

  test("importing 'next/root-params' in pages", async ({ browser }) => {
    const files = new Map([
      ...initialFiles,
      [
        'components/Comp.js',
        outdent`
          import { foo } from 'next/root-params'

          export default function Page() {
            return 'hello world'
          }
        `,
      ],
    ])
    await using sandbox = await createSandbox(browser, next, files)
    const { session } = sandbox

    await session.waitForRedbox()
    expect(await session.getRedboxSource()).toMatch(
      /This API is only available in Server Components/
    )

    if (isTurbopack) {
      await expectInlineSnapshot(
        await next.call<string>('normalizeTestDirContent', await session.getRedboxSource()),
        `
       "./components/Comp.js (1:1)
       Error: You're importing a module that depends on "next/root-params". This API is only available in Server Components in the App Router, but you are using it in the Pages Router.
           Learn more: https://nextjs.org/docs/app/building-your-application/rendering/server-components
       > 1 | import { foo } from 'next/root-params'
           | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
         2 |
         3 | export default function Page() {
         4 |   return 'hello world'

       Ecmascript file had an error

       Import traces:
         Browser:
           ./components/Comp.js
           ./pages/index.js

         SSR:
           ./components/Comp.js
           ./pages/index.js"
      `
      )
    } else if (isRspack) {
      await expectInlineSnapshot(
        takeUpToString(
          await next.call<string>('normalizeTestDirContent', await session.getRedboxSource()),
          '----'
        ),
        `
       "./components/Comp.js
         ╰─▶   × Error:   x You're importing a module that depends on "next/root-params". This API is only available in Server Components in the App Router, but you are using it in the Pages Router.
               │   | Learn more: https://nextjs.org/docs/app/building-your-application/rendering/server-components
               │   |
               │
               │    ,-[1:1]
               │  1 | import { foo } from 'next/root-params'
               │    : ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
               │  2 |
               │  3 | export default function Page() {
               │  4 |   return 'hello world'
               │    \`----"
      `
      )
    } else {
      await expectInlineSnapshot(
        takeUpToString(
          await next.call<string>('normalizeTestDirContent', await session.getRedboxSource()),
          'Import trace for requested module:'
        ),
        `
       "./components/Comp.js
       Error:   x You're importing a module that depends on "next/root-params". This API is only available in Server Components in the App Router, but you are using it in the Pages Router.
         | Learn more: https://nextjs.org/docs/app/building-your-application/rendering/server-components
         |

          ,-[1:1]
        1 | import { foo } from 'next/root-params'
          : ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
        2 | 
        3 | export default function Page() {
        4 |   return 'hello world'
          \`----"
      `
      )
    }
  })

  test.describe("importing 'next/cache' APIs in pages", () => {
    test.each([
      'unstable_cache', // useless in client, but doesn't technically error
      'unstable_noStore', // no-op in client, but allowed for legacy reasons
    ])('%s is allowed', async (api, { browser }) => {
      await using sandbox = await createSandbox(browser, next, initialFiles)
      const { session } = sandbox

      await next.patchFile(
        'components/Comp.js',
        outdent`
          import { ${api} } from 'next/cache'

          export default function Page() {
            return 'hello world'
          }
        `
      )

      await session.waitForNoRedbox()
    })
  })
})

const takeUpToString = (text: string, str: string): string =>
  text.includes(str) ? text.slice(0, text.indexOf(str) + str.length) : text
