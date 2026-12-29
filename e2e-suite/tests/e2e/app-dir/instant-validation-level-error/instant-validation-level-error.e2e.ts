// Ported from test/e2e/app-dir/instant-validation-level-error/instant-validation-level-error.test.ts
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

test.describe('instant validation - level error', { skip: forceGate('!deploy') }, () => {
  if (!isNextDev && !isTurbopack) {
    test.skip('TODO: snapshot tests for webpack', () => {})
    return
  }

  const { next, getInstantInsight, prerender } = setupInstantValidation(
    'test/e2e/app-dir/instant-validation-level-error/instant-validation-level-error.test.ts'
  )

  // Validation level is 'experimental-error'. Implicit validation fires on
  // bare pages in dev AND build — error level applies to both modes.
  // Per-segment overrides (`level`, `true`, `false`) layer on top of this.
  // A `level: 'warning'` override de-escalates a specific route to dev-only.
  //
  // Static-shell concerns are handled by the root layout's Suspense, so the
  // only errors that surface here are instant validation errors — making
  // the level/override behavior cleanly observable.

  if (isNextDev) {
    test.describe('dev', () => {
      test('bare page: implicit validation surfaces a redbox (error level fires)', async ({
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
           "source": "app/bare/page.tsx (11:19) @ Page
         > 11 |   await connection()
              |                   ^",
           "stack": [
             "Page app/bare/page.tsx (11:19)",
           ],
         }
        `
        )
      })

      test('explicit-error page: explicit override at the configured level, instant redbox in dev', async ({
        browser,
      }) => {
        await openPage(browser, next, '/explicit-error')
        await expectInlineSnapshot(
          await getInstantInsight(browser),
          `
         {
           "cause": [
             {
               "label": "Caused by: Instant Validation",
               "source": "app/explicit-error/page.tsx (8:24) @ instant
         >  8 | export const instant = { level: 'experimental-error' as const }
              |                        ^",
               "stack": [
                 "instant app/explicit-error/page.tsx (8:24)",
                 "Set.forEach <anonymous>",
               ],
             },
           ],
           "description": "Next.js encountered uncached data during a navigation.",
           "environmentLabel": "Server",
           "label": "Instant",
           "source": "app/explicit-error/page.tsx (11:19) @ Page
         > 11 |   await connection()
              |                   ^",
           "stack": [
             "Page app/explicit-error/page.tsx (11:19)",
           ],
         }
        `
        )
      })

      test('explicit-true page: aliases to error level, instant redbox in dev', async ({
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
               "source": "app/explicit-true/page.tsx (9:24) @ instant
         >  9 | export const instant = true
              |                        ^",
               "stack": [
                 "instant app/explicit-true/page.tsx (9:24)",
                 "Set.forEach <anonymous>",
               ],
             },
           ],
           "description": "Next.js encountered uncached data during a navigation.",
           "environmentLabel": "Server",
           "label": "Instant",
           "source": "app/explicit-true/page.tsx (12:19) @ Page
         > 12 |   await connection()
              |                   ^",
           "stack": [
             "Page app/explicit-true/page.tsx (12:19)",
           ],
         }
        `
        )
      })

      test('explicit-warning page: per-segment de-escalation still validates in dev', async ({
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
      test('bare page: build validation runs and fails the build', async () => {
        const result = await prerender('/bare')
        await expectInlineSnapshot(
          extractBuildValidationError(result.cliOutput),
          `
         "Error: Route "/bare": Next.js encountered uncached data during prerendering or a navigation.

         \`fetch(...)\` or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

         Ways to fix this:
           - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
           - [cache] Cache the data access with \`"use cache"\` (does not apply to \`connection()\`)
           - [block] Set \`export const instant = false\` to allow a blocking route

         Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
             at a (<anonymous>)
             at body (<anonymous>)
             at html (<anonymous>)
         Build-time instant validation failed for route "/bare".
         To get a more detailed stack trace and pinpoint the issue, try one of the following:
           - Start the app in development mode by running \`next dev\`, then open "/bare" in your browser to investigate the error.
           - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
         Stopping prerender due to instant validation errors."
        `
        )
        expect(result.exitCode).not.toBe(0)
      })

      test('explicit-error page: build validation runs and fails the build', async () => {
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

      test('explicit-true page: build validation runs and fails the build (alias to error)', async () => {
        const result = await prerender('/explicit-true')
        await expectInlineSnapshot(
          extractBuildValidationError(result.cliOutput),
          `
         "Error: Route "/explicit-true": Next.js encountered uncached data during prerendering or a navigation.

         \`fetch(...)\` or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

         Ways to fix this:
           - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
           - [cache] Cache the data access with \`"use cache"\` (does not apply to \`connection()\`)
           - [block] Set \`export const instant = false\` to allow a blocking route

         Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
             at a (<anonymous>)
             at body (<anonymous>)
             at html (<anonymous>)
         Build-time instant validation failed for route "/explicit-true".
         To get a more detailed stack trace and pinpoint the issue, try one of the following:
           - Start the app in development mode by running \`next dev\`, then open "/explicit-true" in your browser to investigate the error.
           - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
         Stopping prerender due to instant validation errors."
        `
        )
        expect(result.exitCode).not.toBe(0)
      })

      test('explicit-warning page: per-segment de-escalation skips build validation', async () => {
        const result = await prerender('/explicit-warning')
        expectBuildValidationSkipped(result)
      })

      test('explicit-false page: opt-out skips validation', async () => {
        const result = await prerender('/explicit-false')
        expectBuildValidationSkipped(result)
      })

      test('layered: bare page under layout-with-instant-false still fails the build', async () => {
        // The intermediate layout's `instant = false` doesn't
        // shield descendants. Build validation runs on the bare page and
        // fails because the 'experimental-error' level applies to build.
        const result = await prerender('/layered')
        await expectInlineSnapshot(
          extractBuildValidationError(result.cliOutput),
          `
         "Error: Route "/layered": Next.js encountered uncached data during prerendering or a navigation.

         \`fetch(...)\` or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

         Ways to fix this:
           - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
           - [cache] Cache the data access with \`"use cache"\` (does not apply to \`connection()\`)
           - [block] Set \`export const instant = false\` to allow a blocking route

         Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
             at a (<anonymous>)
             at body (<anonymous>)
             at html (<anonymous>)
         Build-time instant validation failed for route "/layered".
         To get a more detailed stack trace and pinpoint the issue, try one of the following:
           - Start the app in development mode by running \`next dev\`, then open "/layered" in your browser to investigate the error.
           - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
         Stopping prerender due to instant validation errors."
        `
        )
        expect(result.exitCode).not.toBe(0)
      })
    })
  }
})
