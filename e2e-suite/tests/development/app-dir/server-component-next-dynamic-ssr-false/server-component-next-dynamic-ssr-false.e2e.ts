// Ported from test/development/app-dir/server-component-next-dynamic-ssr-false/server-component-next-dynamic-ssr-false.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'

test.describe('app-dir - server-component-next-dynamic-ssr-false', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/server-component-next-dynamic-ssr-false/server-component-next-dynamic-ssr-false.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should error when use dynamic ssr:false in server component', async ({ browser }) => {
    await openPage(browser, next, '/')
    await overlay(browser).waitForRedbox()
    const redbox = {
      description: await overlay(browser).getRedboxDescription(),
      source: await overlay(browser).getRedboxSource(),
    }

    if (process.env.IS_TURBOPACK_TEST) {
      await expectInlineSnapshot(
        redbox.description,
        `"\`ssr: false\` is not allowed with \`next/dynamic\` in Server Components. Please move it into a Client Component."`
      )
      await expectInlineSnapshot(
        redbox.source,
        `
       "./app/page.js (3:23)
       Error: \`ssr: false\` is not allowed with \`next/dynamic\` in Server Components. Please move it into a Client Component.
         1 | import dynamic from 'next/dynamic'
         2 |
       > 3 | const DynamicClient = dynamic(() => import('./client'), { ssr: false })
           |                       ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
         4 |
         5 | export default function Page() {
         6 |   return <DynamicClient />

       Ecmascript file had an error"
      `
      )
    } else if (process.env.NEXT_RSPACK) {
      await expectInlineSnapshot(
        redbox.description,
        `"  ╰─▶   × Error:   x \`ssr: false\` is not allowed with \`next/dynamic\` in Server Components. Please move it into a Client Component."`
      )
      await expectInlineSnapshot(
        redbox.source,
        `
       "./app/page.js
         ╰─▶   × Error:   x \`ssr: false\` is not allowed with \`next/dynamic\` in Server Components. Please move it into a Client Component.
               │    ,-[3:1]
               │  1 | import dynamic from 'next/dynamic'
               │  2 |
               │  3 | const DynamicClient = dynamic(() => import('./client'), { ssr: false })
               │    :                       ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
               │  4 |
               │  5 | export default function Page() {
               │  6 |   return <DynamicClient />
               │    \`----
               │"
      `
      )
    } else {
      await expectInlineSnapshot(
        redbox.description,
        `"  x \`ssr: false\` is not allowed with \`next/dynamic\` in Server Components. Please move it into a Client Component."`
      )
      await expectInlineSnapshot(
        redbox.source,
        `
         "./app/page.js
         Error:   x \`ssr: false\` is not allowed with \`next/dynamic\` in Server Components. Please move it into a Client Component.
            ,-[3:1]
          1 | import dynamic from 'next/dynamic'
          2 | 
          3 | const DynamicClient = dynamic(() => import('./client'), { ssr: false })
            :                       ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
          4 | 
          5 | export default function Page() {
          6 |   return <DynamicClient />
            \`----"
        `
      )
    }
  })
})
