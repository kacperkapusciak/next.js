// Ported from test/e2e/app-dir/use-cache-hanging-inputs/use-cache-hanging-inputs.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import escapeStringRegexp from 'escape-string-regexp'
import stripAnsi from 'strip-ansi'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'

// `toIncludeRepeated()` compiles its argument as a regular expression too.
const countMatches = (text: string, pattern: string) =>
  text.match(new RegExp(pattern, 'g'))?.length ?? 0

const timeoutErrorMessage =
  'A `"use cache"` function took too long during prerendering. The most common cause is passing unresolved request-specific arguments, such as `params` or `searchParams`, into the cached function. Resolve the data before calling the function and pass only the values you need.\nLearn more: https://nextjs.org/docs/messages/next-request-in-use-cache'

function expectedTimeoutErrorMessage(route: string) {
  return `Route "${route}": ${timeoutErrorMessage}`
}

test.describe('use-cache-hanging-inputs', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/use-cache-hanging-inputs/use-cache-hanging-inputs.test.ts',
    setup: {
      skipStart: !isNextDev,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test.describe(
      'when an uncached promise is used inside of "use cache"',
      { skip: 'TODO(restart-on-cache-miss): reenable when fixed' },
      () => {
        test('should show an error toast after a timeout', async ({ browser }) => {
          const outputIndex = (await next.get<string>('cliOutput')).length
          await openPage(browser, next, '/uncached-promise')

          // The request is pending while we stall on the hanging inputs, and
          // playwright will wait for the load even before continuing. So we don't
          // need to wait for the "use cache" timeout of 50 seconds here.

          await overlay(browser).openRedbox()

          const errorCount = await overlay(browser).getRedboxTotalErrorCount()
          const errorDescription = await overlay(browser).getRedboxDescription()
          const errorSource = await overlay(browser).getRedboxSource()

          expect(errorCount).toBe(1)
          expect(errorDescription).toBe(expectedTimeoutErrorMessage('/uncached-promise'))

          const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

          await expectInlineSnapshot(
            errorSource,
            `
         "app/uncached-promise/page.tsx (10:13) @ Foo

            8 | }
            9 |
         > 10 | const Foo = async ({ promise }) => {
              |             ^
           11 |   'use cache'
           12 |
           13 |   return ("
        `
          )

          expect(cliOutput).toContain(`Error: ${expectedTimeoutErrorMessage('/uncached-promise')}
    at Foo (app/uncached-promise/page.tsx:10:13)`)
        })
      }
    )

    test.describe(
      'when an uncached promise is used inside of a nested "use cache"',
      { skip: 'TODO(restart-on-cache-miss): reenable when fixed' },
      () => {
        test('should show an error toast after a timeout', async ({ browser }) => {
          const outputIndex = (await next.get<string>('cliOutput')).length
          await openPage(browser, next, '/uncached-promise-nested')

          // The request is pending while we stall on the hanging inputs, and
          // playwright will wait for the load even before continuing. So we don't
          // need to wait for the "use cache" timeout of 50 seconds here.

          await overlay(browser).openRedbox()

          const errorCount = await overlay(browser).getRedboxTotalErrorCount()
          const errorDescription = await overlay(browser).getRedboxDescription()
          const errorSource = await overlay(browser).getRedboxSource()

          expect(errorCount).toBe(1)
          expect(errorDescription).toBe(expectedTimeoutErrorMessage('/uncached-promise-nested'))

          const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

          await expectInlineSnapshot(
            errorSource,
            `
         "app/uncached-promise-nested/page.tsx (16:1) @ indirection

           14 | }
           15 |
         > 16 | async function indirection(promise: Promise<number>) {
              | ^
           17 |   'use cache'
           18 |
           19 |   return getCachedData(promise)"
        `
          )

          expect(cliOutput)
            .toContain(`Error: ${expectedTimeoutErrorMessage('/uncached-promise-nested')}
    at indirection (app/uncached-promise-nested/page.tsx:16:1)
    at Page (app/uncached-promise-nested/page.tsx:23:22)`)
        })
      }
    )

    test.describe(
      'when a "use cache" function is closing over an uncached promise',
      { skip: 'TODO(restart-on-cache-miss): reenable when fixed' },
      () => {
        test('should show an error toast after a timeout', async ({ browser }) => {
          const outputIndex = (await next.get<string>('cliOutput')).length
          await openPage(browser, next, '/bound-args')

          // The request is pending while we stall on the hanging inputs, and
          // playwright will wait for the load even before continuing. So we don't
          // need to wait for the "use cache" timeout of 50 seconds here.

          await overlay(browser).openRedbox()

          const errorCount = await overlay(browser).getRedboxTotalErrorCount()
          const errorDescription = await overlay(browser).getRedboxDescription()
          const errorSource = await overlay(browser).getRedboxSource()

          expect(errorCount).toBe(1)

          const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

          expect(errorDescription).toBe(expectedTimeoutErrorMessage('/bound-args'))

          await expectInlineSnapshot(
            errorSource,
            `
         "app/bound-args/page.tsx (13:15) @ Foo

           11 |   const uncachedDataPromise = fetchUncachedData()
           12 |
         > 13 |   const Foo = async () => {
              |               ^
           14 |     'use cache'
           15 |
           16 |     return ("
        `
          )

          expect(cliOutput).toContain(`Error: ${expectedTimeoutErrorMessage('/bound-args')}
    at Foo (app/bound-args/page.tsx:13:15)`)
        })
      }
    )

    test.describe('when an error is thrown', () => {
      test('should show an error overlay with only one error', async ({ browser }) => {
        await openPage(browser, next, '/error')

        await overlay(browser).waitForRedbox()

        const count = await overlay(browser).getRedboxTotalErrorCount()
        const title = await overlay(browser).getRedboxTitle()
        const description = await overlay(browser).getRedboxDescription()

        expect({ count, title, description }).toEqual({
          count: 1,
          title: 'Runtime Error\nCache',
          description: 'kaputt!',
        })
      })
    })
  } else {
    // TODO: Be more precise about the expected error messages and stacks.
    test('should fail the build with errors after a timeout', async () => {
      expect(
        await next.call('start').then(
          () => 'started',
          () => 'failed'
        )
      ).toBe('failed')
      const cliOutput = await next.get<string>('cliOutput')

      expect(cliOutput).toContain(createExpectedBuildErrorMessage('/error'))
      expect(cliOutput).toContain('Error: kaputt!')

      expect(countMatches(cliOutput, escapeStringRegexp(timeoutErrorMessage))).toBe(4)

      expect(cliOutput).toContain(createExpectedBuildErrorMessage('/bound-args'))

      expect(cliOutput).toContain(createExpectedBuildErrorMessage('/transformed-params/[slug]'))

      expect(cliOutput).toContain(createExpectedBuildErrorMessage('/uncached-promise'))

      expect(cliOutput).toContain(createExpectedBuildErrorMessage('/uncached-promise-nested'))
    })
  }
})

function createExpectedBuildErrorMessage(pathname: string) {
  return `Error occurred prerendering page "${pathname}". Read more: https://nextjs.org/docs/messages/prerender-error`
}
