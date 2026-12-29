// Ported from test/e2e/app-dir/incompatible-parallel-route-slots/incompatible-parallel-route-slots.test.ts
// Sandbox: fresh
import { stripVTControlCharacters as stripAnsi } from 'node:util'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, expectRedbox } from '../../../../support/overlay.ts'

test.describe('incompatible-parallel-route-slots', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/incompatible-parallel-route-slots/incompatible-parallel-route-slots.test.ts',
    setup: { skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('reports the layout whose slots cannot render the same URLs', async ({ browser }) => {
    if (isNextDev) {
      await next.call('start')
      await openPage(browser, next, '/foo')

      if (isTurbopack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "Parallel route slots cannot render the same URLs",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "./app/layout.tsx
         Error: Parallel route slots cannot render the same URLs
         The following layouts have parallel route slots that cannot render the same URLs:
         app/layout.tsx
         - /bar is missing a matching page or default.tsx in @left
         - /foo is missing a matching page or default.tsx in @right
         Every URL matched by one slot must have a matching page or default.tsx in every sibling slot.",
           "stack": [],
         }
        `,
          { next }
        )
      } else {
        // Webpack and Rspack surface the filesystem-watcher error through the
        // same HMR server-error path.
        await expectRedbox(
          browser,
          `
         {
           "description": "app/layout.tsx",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "The following layouts have parallel route slots that cannot render the same URLs:
         app/layout.tsx
         - /bar is missing a matching page or default.tsx in @left
         - /foo is missing a matching page or default.tsx in @right
         Every URL matched by one slot must have a matching page or default.tsx in every sibling slot.",
           "stack": [],
         }
        `,
          { next }
        )
      }

      const response = await (await fetch(next.url + '/foo')).text()
      const cliOutput = await next.get<string>('cliOutput')
      expect(`${stripAnsi(cliOutput)}\n${response}`).not.toContain(
        'strict route matching retained the incomplete route matcher'
      )
      expectDefaultStrictRouteMatchingWarning(cliOutput)
    } else {
      const startError = await next.call('start').then(
        () => undefined,
        (error: Error) => error
      )
      expect(startError).toBeDefined()
      const cliOutput = await next.get<string>('cliOutput')

      await expectInlineSnapshot(
        extractIncompatibleSlotsError(cliOutput),
        `
       "The following layouts have parallel route slots that cannot render the same URLs:
       app/layout.tsx
       - /bar is missing a matching page or default.tsx in @left
       - /foo is missing a matching page or default.tsx in @right

       Every URL matched by one slot must have a matching page or default.tsx in every sibling slot."
      `
      )

      // The structural diagnostic should be emitted before the loader-tree
      // invariant that guards the pruning implementation.
      expect(stripAnsi(cliOutput)).not.toContain(
        'strict route matching retained the incomplete route matcher'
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

function extractIncompatibleSlotsError(output: string): string {
  const normalizedOutput = stripAnsi(output)
  const start = normalizedOutput.indexOf(
    'The following layouts have parallel route slots that cannot render the same URLs:'
  )
  const finalLine =
    'Every URL matched by one slot must have a matching page or default.tsx in every sibling slot.'
  const end = normalizedOutput.indexOf(finalLine, start)

  expect(start).not.toBe(-1)
  expect(end).not.toBe(-1)

  return normalizedOutput.slice(start, end + finalLine.length)
}
