// Ported from test/e2e/app-dir/canonical-interception-routes/canonical-interception-routes.test.ts
// Sandbox: fresh
import { stripVTControlCharacters } from 'node:util'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, expectRedbox } from '../../../../support/overlay.ts'

test.describe('canonical-interception-routes', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/canonical-interception-routes/canonical-interception-routes.test.ts',
    setup: { skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('requires a canonical hard-navigation route for every interception route', async ({
    browser,
  }) => {
    if (isNextDev) {
      await next.call('start')
      await openPage(browser, next, '/')

      if (isTurbopack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "Interception routes must have a canonical route",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "./app/@modal/(.)missing/[id]/page.tsx
         Error: Interception routes must have a canonical route
         The following interception routes do not have a canonical route:
         - /(.)missing/[id] (expected /missing/[id])
         Every interception route must have a matching non-interception route so the URL can be loaded directly or refreshed.",
           "stack": [],
         }
        `,
          { next }
        )
      } else {
        await expectRedbox(
          browser,
          `
         {
           "description": "- /(.)missing/[id] (expected /missing/[id])",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "The following interception routes do not have a canonical route:
         - /(.)missing/[id] (expected /missing/[id])
         Every interception route must have a matching non-interception route so the URL can be loaded directly or refreshed.",
           "stack": [],
         }
        `,
          { next }
        )
      }

      expectDefaultStrictRouteMatchingWarning(await next.get<string>('cliOutput'))
    } else {
      const startError = await next.call('start').then(
        () => undefined,
        (error: Error) => error
      )
      expect(startError).toBeDefined()
      const cliOutput = await next.get<string>('cliOutput')

      await expectInlineSnapshot(
        extractMissingCanonicalRoutesError(cliOutput),
        `
       "The following interception routes do not have a canonical route:
       - /(.)missing/[id] (expected /missing/[id])

       Every interception route must have a matching non-interception route so the URL can be loaded directly or refreshed."
      `
      )
      expectDefaultStrictRouteMatchingWarning(cliOutput)
    }
  })
})

function expectDefaultStrictRouteMatchingWarning(output: string): void {
  expect(stripVTControlCharacters(output)).toContain(
    'you can temporarily restore loose route matching by setting `deprecated.looseRouteMatching` to `true`'
  )
}

function extractMissingCanonicalRoutesError(output: string): string {
  const normalizedOutput = stripVTControlCharacters(output)
  const start = normalizedOutput.indexOf(
    'The following interception routes do not have a canonical route:'
  )
  const finalLine =
    'Every interception route must have a matching non-interception route so the URL can be loaded directly or refreshed.'
  const end = normalizedOutput.indexOf(finalLine, start)

  expect(start).not.toBe(-1)
  expect(end).not.toBe(-1)

  return normalizedOutput.slice(start, end + finalLine.length)
}
