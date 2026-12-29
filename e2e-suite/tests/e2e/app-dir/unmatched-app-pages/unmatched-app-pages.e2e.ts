// Ported from test/e2e/app-dir/unmatched-app-pages/unmatched-app-pages.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, expectRedbox } from '../../../../support/overlay.ts'

test.describe('unmatched-app-pages', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/unmatched-app-pages/unmatched-app-pages.test.ts',
    setup: {
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('reports every page excluded from all complete routes', async ({ browser }) => {
    if (isNextDev) {
      await next.call('start')
      await openPage(browser, next, '/')

      // This fixture also contains incompatible slot topology. Once that
      // validation is enabled it is the more actionable primary dev error;
      // production below still verifies that every unmatched page is reported.
      if (isTurbopack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "Parallel route slots cannot render the same URLs",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "./app/declared-children/layout.tsx
         Error: Parallel route slots cannot render the same URLs
         The following layouts have parallel route slots that cannot render the same URLs:
         app/declared-children/layout.tsx
         - /declared-children/details is missing a matching page or default.tsx in children
         Every URL matched by one slot must have a matching page or default.tsx in every sibling slot.",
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
           "description": "app/declared-children/layout.tsx",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "The following layouts have parallel route slots that cannot render the same URLs:
         app/declared-children/layout.tsx
         - /declared-children/details is missing a matching page or default.tsx in children
         Every URL matched by one slot must have a matching page or default.tsx in every sibling slot.",
           "stack": [],
         }
        `,
          { next }
        )
      }

      expectDefaultStrictRouteMatchingWarning(await next.get<string>('cliOutput'))
    } else {
      expect(
        await next.call('start').then(
          () => 'started',
          () => 'failed'
        )
      ).toBe('failed')
      const cliOutput = await next.get<string>('cliOutput')

      await expectInlineSnapshot(
        extractUnmatchedPagesError(cliOutput),
        `
       "The following page files do not match any complete route:
       - app/(pruning-group)/grouped/[...slug]/page.tsx
       - app/declared-children/@panel/details/page.tsx
       - app/disagreeing-slots/@first/foo/page.tsx
       - app/disagreeing-slots/@second/bar/page.tsx
       - app/disagreeing-slots/[...slug]/page.tsx
       - app/nested-parallel/@outer/[...slug]/page.tsx
       - app/nested-parallel/[...slug]/page.tsx
       - app/optional-catchall/[[...slug]]/page.tsx

       Every page must be part of at least one complete route. Add matching pages or default files for the sibling parallel route slots, or remove the unreachable pages."
      `
      )
      expectDefaultStrictRouteMatchingWarning(cliOutput)
    }
  })
})

function expectDefaultStrictRouteMatchingWarning(output: string): void {
  expect(stripAnsi(output)).toContain(
    'you can temporarily restore loose route matching by setting `deprecated.looseRouteMatching` to `true`'
  )
}

function extractUnmatchedPagesError(output: string): string {
  const normalizedOutput = stripAnsi(output)
  const start = normalizedOutput.indexOf(
    'The following page files do not match any complete route:'
  )
  const finalLine =
    'Every page must be part of at least one complete route. Add matching pages or default files for the sibling parallel route slots, or remove the unreachable pages.'
  const end = normalizedOutput.indexOf(finalLine, start)

  expect(start).not.toBe(-1)
  expect(end).not.toBe(-1)

  return normalizedOutput.slice(start, end + finalLine.length)
}
