// Ported from test/e2e/app-dir/error-on-next-codemod-comment/error-on-next-codemod-comment.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { AsyncResource } from 'node:async_hooks'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'

test.describe('app-dir - error-on-next-codemod-comment', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/error-on-next-codemod-comment/error-on-next-codemod-comment.test.ts',
    setup: { skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test.beforeAll(async () => {
      await next.call('start')
    })

    test('should error with swc if you have codemod comments left', async ({ browser }) => {
      await openPage(browser, next, '/')

      await overlay(browser).waitForRedbox()

      if (process.env.IS_TURBOPACK_TEST) {
        await expectInlineSnapshot(
          await overlay(browser).getRedboxSource(),
          `
           "./app/page.tsx (2:2)
           Error: You have an unresolved @next/codemod comment "remove jsx of next line" that needs review.
               After review, either remove the comment if you made the necessary changes or replace "@next-codemod-error" with "@next-codemod-ignore" to bypass the build error if no action at this line can be taken.
             1 | export default function Page() {
           > 2 |   // @next-codemod-error remove jsx of next line
               |  ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
             3 |   return <p>hello world</p>
             4 | }
             5 |

           Ecmascript file had an error"
          `
        )
      } else if (process.env.NEXT_RSPACK) {
        await expectInlineSnapshot(
          await overlay(browser).getRedboxSource(),
          `
         "./app/page.tsx
           ╰─▶   × Error:   x You have an unresolved @next/codemod comment "remove jsx of next line" that needs review.
                 │   | After review, either remove the comment if you made the necessary changes or replace "@next-codemod-error" with "@next-codemod-ignore" to bypass the build error if no action at this line can be taken.
                 │
                 │    ,-[2:1]
                 │  1 | export default function Page() {
                 │  2 |   // @next-codemod-error remove jsx of next line
                 │    :  ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
                 │  3 |   return <p>hello world</p>
                 │  4 | }
                 │    \`----
                 │"
        `
        )
      } else {
        await expectInlineSnapshot(
          await overlay(browser).getRedboxSource(),
          `
         "./app/page.tsx
         Error:   x You have an unresolved @next/codemod comment "remove jsx of next line" that needs review.
           | After review, either remove the comment if you made the necessary changes or replace "@next-codemod-error" with "@next-codemod-ignore" to bypass the build error if no action at this line can be taken.

            ,-[2:1]
          1 | export default function Page() {
          2 |   // @next-codemod-error remove jsx of next line
            :  ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
          3 |   return <p>hello world</p>
          4 | }
            \`----"
        `
        )
      }
    })

    test('should error with inline comment as well', async ({ browser }) => {
      await next.patchFile(
        'app/page.tsx',
        (code) =>
          code!.replace(
            '// @next-codemod-error remove jsx of next line',
            '/* @next-codemod-error remove jsx of next line */'
          ),
        // `patchFile` runs its callback from the app host's messages, outside this test.
        // Bound to the test, e2e does not cancel its steps.
        AsyncResource.bind(async () => {
          await openPage(browser, next, '/')
          // 10 s for `retry`, and 5 s for the last attempt it may start.
          await expect(async () => {
            await overlay(browser).waitForRedbox()
          }).toPass({ timeout: 15_000 })
        })
      )
    })

    test('should disappear the error when you rre the codemod comment', async ({ browser }) => {
      await openPage(browser, next, '/')

      await overlay(browser).waitForRedbox()

      await next.patchFile(
        'app/page.tsx',
        (code) => code!.replace('// @next-codemod-error remove jsx of next line', ''),
        AsyncResource.bind(async () => {
          // 10 s for `retry`, and 5 s for the last attempt it may start.
          await expect(async () => {
            await overlay(browser).waitForNoRedbox()
          }).toPass({ timeout: 15_000 })
        })
      )
    })

    test('should disappear the error when you replace with bypass comment', async ({ browser }) => {
      await openPage(browser, next, '/')

      await overlay(browser).waitForRedbox()

      await next.patchFile(
        'app/page.tsx',
        (code) => code!.replace('@next-codemod-error', '@next-codemod-bypass'),
        AsyncResource.bind(async () => {
          // 10 s for `retry`, and 5 s for the last attempt it may start.
          await expect(async () => {
            await overlay(browser).waitForNoRedbox()
          }).toPass({ timeout: 15_000 })
        })
      )
    })
  } else {
    test('should fail the build with next build', async () => {
      const error = await next.call('start').then(
        () => undefined,
        (reason: unknown) => reason
      )
      expect(error instanceof Error).toBe(true)
      expect(await next.get<string>('cliOutput')).toContain(
        'You have an unresolved @next/codemod comment "remove jsx of next line" that needs review.'
      )
    })
  }
})
