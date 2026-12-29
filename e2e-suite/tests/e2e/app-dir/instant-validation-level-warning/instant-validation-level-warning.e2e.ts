// Ported from test/e2e/app-dir/instant-validation-level-warning/instant-validation-level-warning.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'
import {
  expectBuildValidationSkipped,
  extractBuildValidationError,
  setupInstantValidation,
} from '../instant-validation-level-default/instant-validation-level.util.ts'

test.describe('instant validation - level warning', { skip: forceGate('!deploy') }, () => {
  if (!isNextDev && !isTurbopack) {
    test.skip('TODO: snapshot tests for webpack', () => {})
    return
  }

  const { next, getInstantInsight, prerender } = setupInstantValidation(
    'test/e2e/app-dir/instant-validation-level-warning/instant-validation-level-warning.test.ts'
  )

  // Validation level is 'warning'. Implicit validation fires on bare
  // pages in dev only — build does not validate unless a segment
  // explicitly escalates with `level: 'experimental-error'`. Per-segment overrides
  // (`level`, `true`, `false`) layer on top of this.
  //
  // Static-shell concerns are handled by the root layout's Suspense, so
  // the only errors that surface here are instant validation errors —
  // making the level/override behavior cleanly observable.

  if (isNextDev) {
    test.describe('dev', () => {
      test('bare page: implicit validation surfaces a redbox (warning level fires)', async ({
        browser,
      }) => {
        await openPage(browser, next, '/bare')
        await expectInlineSnapshot(
          await getInstantInsight(browser),
          `
         {
           "description": "Next.js encountered uncached data during a navigation.",
           "environmentLabel": "Server",
           "label": "Instant",
           "source": "app/bare/page.tsx (10:19) @ Page
         > 10 |   await connection()
              |                   ^",
           "stack": [
             "Page app/bare/page.tsx (10:19)",
           ],
         }
        `
        )
      })

      test('explicit-error page: instant redbox surfaces in dev', async ({ browser }) => {
        await openPage(browser, next, '/explicit-error')
        await expectInlineSnapshot(
          await getInstantInsight(browser),
          `
         {
           "cause": [
             {
               "label": "Caused by: Instant Validation",
               "source": "app/explicit-error/page.tsx (7:24) @ instant
         >  7 | export const instant = { level: 'experimental-error' as const }
              |                        ^",
               "stack": [
                 "instant app/explicit-error/page.tsx (7:24)",
                 "Set.forEach <anonymous>",
               ],
             },
           ],
           "description": "Next.js encountered uncached data during a navigation.",
           "environmentLabel": "Server",
           "label": "Instant",
           "source": "app/explicit-error/page.tsx (10:19) @ Page
         > 10 |   await connection()
              |                   ^",
           "stack": [
             "Page app/explicit-error/page.tsx (10:19)",
           ],
         }
        `
        )
      })

      test('explicit-true page: aliases to warning level, instant redbox in dev', async ({
        browser,
      }) => {
        await openPage(browser, next, '/explicit-true')
        await expectInlineSnapshot(
          await getInstantInsight(browser),
          `
         {
           "cause": [
             {
               "label": "Caused by: Instant Validation",
               "source": "app/explicit-true/page.tsx (8:24) @ instant
         >  8 | export const instant = true
              |                        ^",
               "stack": [
                 "instant app/explicit-true/page.tsx (8:24)",
                 "Set.forEach <anonymous>",
               ],
             },
           ],
           "description": "Next.js encountered uncached data during a navigation.",
           "environmentLabel": "Server",
           "label": "Instant",
           "source": "app/explicit-true/page.tsx (11:19) @ Page
         > 11 |   await connection()
              |                   ^",
           "stack": [
             "Page app/explicit-true/page.tsx (11:19)",
           ],
         }
        `
        )
      })

      test('explicit-warning page: explicit override at the configured level, instant redbox in dev', async ({
        browser,
      }) => {
        await openPage(browser, next, '/explicit-warning')
        await expectInlineSnapshot(
          await getInstantInsight(browser),
          `
         {
           "cause": [
             {
               "label": "Caused by: Instant Validation",
               "source": "app/explicit-warning/page.tsx (8:24) @ instant
         >  8 | export const instant = { level: 'warning' as const }
              |                        ^",
               "stack": [
                 "instant app/explicit-warning/page.tsx (8:24)",
                 "Set.forEach <anonymous>",
               ],
             },
           ],
           "description": "Next.js encountered uncached data during a navigation.",
           "environmentLabel": "Server",
           "label": "Instant",
           "source": "app/explicit-warning/page.tsx (11:19) @ Page
         > 11 |   await connection()
              |                   ^",
           "stack": [
             "Page app/explicit-warning/page.tsx (11:19)",
           ],
         }
        `
        )
      })

      test('explicit-false page: opt-out suppresses validation, no redbox', async ({ browser }) => {
        await openPage(browser, next, '/explicit-false')
        await browser.locator('main').waitFor({ timeout: 5_000 })
        await overlay(browser).waitForNoErrorToast({ waitInMs: 500 })
      })

      test('layered: bare page under layout-with-instant-false still validates', async ({
        browser,
      }) => {
        // The intermediate layout exports `instant = false`, but
        // that's per-segment — it doesn't shield descendants. The bare
        // page should still surface an instant redbox in dev.
        await openPage(browser, next, '/layered')
        await expectInlineSnapshot(
          await getInstantInsight(browser),
          `
         {
           "description": "Next.js encountered uncached data during a navigation.",
           "environmentLabel": "Server",
           "label": "Instant",
           "source": "app/layered/page.tsx (8:19) @ Page
         >  8 |   await connection()
              |                   ^",
           "stack": [
             "Page app/layered/page.tsx (8:19)",
           ],
         }
        `
        )
      })
    })
  } else {
    test.describe('build', () => {
      test('bare page: build skips validation (warning is dev-only)', async () => {
        const result = await prerender('/bare')
        expectBuildValidationSkipped(result)
      })

      test('explicit-error page: per-segment escalation runs build validation and fails', async () => {
        const result = await prerender('/explicit-error')
        await expectInlineSnapshot(
          extractBuildValidationError(result.cliOutput),
          `
         "Error: Route "/explicit-error": Next.js encountered uncached data during prerendering or a navigation.

         \`fetch(...)\` or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

         Ways to fix this:
           - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
           - [cache] Cache the data access with \`"use cache"\` (does not apply to \`connection()\`)
           - [block] Set \`export const instant = false\` to allow a blocking route

         Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
             at a (<anonymous>)
             at body (<anonymous>)
             at html (<anonymous>)
         Build-time instant validation failed for route "/explicit-error".
         To get a more detailed stack trace and pinpoint the issue, try one of the following:
           - Start the app in development mode by running \`next dev\`, then open "/explicit-error" in your browser to investigate the error.
           - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
         Stopping prerender due to instant validation errors."
        `
        )
        expect(result.exitCode).not.toBe(0)
      })

      test('explicit-true page: build skips validation (alias to warning)', async () => {
        const result = await prerender('/explicit-true')
        expectBuildValidationSkipped(result)
      })

      test('explicit-warning page: build skips validation (explicit warning is dev-only)', async () => {
        const result = await prerender('/explicit-warning')
        expectBuildValidationSkipped(result)
      })

      test('explicit-false page: opt-out skips validation', async () => {
        const result = await prerender('/explicit-false')
        expectBuildValidationSkipped(result)
      })

      test('layered: bare page under layout-with-instant-false skips validation in build (warning is dev-only)', async () => {
        const result = await prerender('/layered')
        expectBuildValidationSkipped(result)
      })
    })
  }
})
