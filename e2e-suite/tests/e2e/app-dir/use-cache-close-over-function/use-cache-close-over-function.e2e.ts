// Ported from test/e2e/app-dir/use-cache-close-over-function/use-cache-close-over-function.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('use-cache-close-over-function', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/use-cache-close-over-function/use-cache-close-over-function.test.ts',
    setup: {
      skipStart: !isNextDev,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('should show an error toast for client-side usage', async ({ browser }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/client')

      await overlay(browser).openRedbox()

      const errorDescription = await overlay(browser).getRedboxDescription()
      const errorSource = await overlay(browser).getRedboxSource()

      await expectInlineSnapshot(
        errorDescription,
        `
        "Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server". Or maybe you meant to call this function rather than return it.
          [function fn]
           ^^^^^^^^^^^"
      `
      )

      await expectInlineSnapshot(
        errorSource,
        `
        "app/client/page.tsx (8:3) @ createCachedFn

           6 |   }
           7 |
        >  8 |   return async () => {
             |   ^
           9 |     'use cache'
          10 |     return Math.random() + fn()
          11 |   }"
      `
      )

      const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
      expect(cliOutput).toContain(
        '' +
          'Error: Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server". Or maybe you meant to call this function rather than return it.' +
          '\n  [function fn]' +
          '\n   ^^^^^^^^^^^' +
          '\n    at createCachedFn (app/client/page.tsx:8:3)' +
          '\n    at Page (app/client/page.tsx:15:28)' +
          '\n   6 |   }' +
          '\n   7 |' +
          '\n>  8 |   return async () => {' +
          '\n     |   ^' +
          "\n   9 |     'use cache'" +
          '\n  10 |     return Math.random() + fn()' +
          '\n  11 |   }'
      )
    })

    test('should show the error overlay for server-side usage', async ({ browser }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/server')

      await overlay(browser).waitForRedbox()

      const errorDescription = await overlay(browser).getRedboxDescription()
      const errorSource = await overlay(browser).getRedboxSource()

      await expectInlineSnapshot(
        errorDescription,
        `
        "Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server". Or maybe you meant to call this function rather than return it.
          [function fn]
           ^^^^^^^^^^^"
      `
      )

      await expectInlineSnapshot(
        errorSource,
        `
        "app/server/page.tsx (6:3) @ createCachedFn

          4 |   }
          5 |
        > 6 |   return async () => {
            |   ^
          7 |     'use cache'
          8 |     return Math.random() + fn()
          9 |   }"
      `
      )

      const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
      expect(cliOutput).toContain(
        isTurbopack
          ? '' +
              'Error: Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server". Or maybe you meant to call this function rather than return it.' +
              '\n  [function fn]' +
              '\n   ^^^^^^^^^^^' +
              '\n    at createCachedFn (app/server/page.tsx:6:3)' +
              '\n    at module evaluation (app/server/page.tsx:12:24)'
          : '' +
              'Error: Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server". Or maybe you meant to call this function rather than return it.' +
              '\n  [function fn]' +
              '\n   ^^^^^^^^^^^' +
              '\n    at createCachedFn (app/server/page.tsx:6:3)' +
              '\n    at eval (app/server/page.tsx:12:24)' +
              // TODO(veil): Should be source-mapped.
              '\n    at <unknown> (rsc)'
      )
      expect(cliOutput).toContain(
        '' + '\n> 6 |   return async () => {' + '\n    |   ^' + "\n  7 |     'use cache'"
      )
    })
  } else {
    test('should fail the build with an error', async () => {
      expect(
        await next.call('start').then(
          () => 'started',
          () => 'failed'
        )
      ).toBe('failed')
      const cliOutput = await next.get<string>('cliOutput')

      const expected = `
Error: Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server". Or maybe you meant to call this function rather than return it.
  [function]
   ^^^^^^^^`
      // Vercel removes indentation from build log lines.
      const normalize = (output: string) =>
        isNextDeploy ? output.replace(/^[ \t]+/gm, '') : output
      expect(normalize(cliOutput)).toContain(normalize(expected))

      expect(cliOutput).toMatch(/Error occurred prerendering page "\/(client|server)"/)
    })
  }
})
