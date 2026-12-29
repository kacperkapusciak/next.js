// Ported from test/e2e/app-dir/instant-validation-level-manual-warning/instant-validation-level-manual-warning.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, loadRepoHelper, overlay } from '../../../../support/overlay.ts'
import {
  expectBuildValidationSkipped,
  extractBuildValidationError,
  parseValidationMessages,
  setupInstantValidation,
} from '../instant-validation-level-default/instant-validation-level.util.ts'

const { getPrerenderOutput } = await loadRepoHelper<
  typeof import('../../../../../test/e2e/app-dir/cache-components-errors/utils.ts')
>('test/e2e/app-dir/cache-components-errors/utils.ts')

test.describe('instant validation - level manual-warning', { skip: forceGate('!deploy') }, () => {
  if (!isNextDev && !isTurbopack) {
    test.skip('TODO: snapshot tests for webpack', () => {})
    return
  }

  const { next, getInstantInsight, prerender } = setupInstantValidation(
    'test/e2e/app-dir/instant-validation-level-manual-warning/instant-validation-level-manual-warning.test.ts'
  )

  // The fixture has two parallel route trees:
  //
  // - `with-root-suspense/`: layout wraps {children} in Suspense, so
  //   static-shell validation is satisfied for pages that access runtime
  //   data at the top. Under 'manual-warning', instant validation only
  //   runs on segments that explicitly opt in via `instant`, so
  //   violating bare pages produce no errors at all.
  //
  // - `without-root-suspense/`: layout renders {children} directly. A
  //   bare violating page has no Suspense between the layout and the
  //   runtime data, so static-shell validation surfaces an error. Under
  //   'manual-warning', instant validation still does not run on bare
  //   pages, so the error visible to the user is a static-shell error —
  //   distinct from the instant validation error format.
  //
  // The contrast between the two trees demonstrates that 'manual-warning'
  // does not silently opt routes into instant validation that hadn't
  // asked for it.

  test.describe('with-root-suspense', () => {
    if (isNextDev) {
      test.describe('dev', () => {
        test('bare page: no errors (static shell satisfied, no manual opt-in)', async ({
          browser,
        }) => {
          await openPage(browser, next, '/with-root-suspense/bare')
          await browser.locator('main').waitFor({ timeout: 5_000 })
          await overlay(browser).waitForNoErrorToast({ waitInMs: 500 })
        })

        test('explicit-error page: instant redbox surfaces under manual-warning', async ({
          browser,
        }) => {
          await openPage(browser, next, '/with-root-suspense/explicit-error')
          await expectInlineSnapshot(
            await getInstantInsight(browser),
            `
           {
             "cause": [
               {
                 "label": "Caused by: Instant Validation",
                 "source": "app/with-root-suspense/explicit-error/page.tsx (8:24) @ instant
           >  8 | export const instant = { level: 'experimental-error' as const }
                |                        ^",
                 "stack": [
                   "instant app/with-root-suspense/explicit-error/page.tsx (8:24)",
                   "Set.forEach <anonymous>",
                 ],
               },
             ],
             "description": "Next.js encountered uncached data during a navigation.",
             "environmentLabel": "Server",
             "label": "Instant",
             "source": "app/with-root-suspense/explicit-error/page.tsx (11:19) @ Page
           > 11 |   await connection()
                |                   ^",
             "stack": [
               "Page app/with-root-suspense/explicit-error/page.tsx (11:19)",
             ],
           }
          `
          )
        })

        test('explicit-true page: opt-in falls back to warning level, instant redbox in dev', async ({
          browser,
        }) => {
          await openPage(browser, next, '/with-root-suspense/explicit-true')
          await expectInlineSnapshot(
            await getInstantInsight(browser),
            `
           {
             "cause": [
               {
                 "label": "Caused by: Instant Validation",
                 "source": "app/with-root-suspense/explicit-true/page.tsx (7:24) @ instant
           >  7 | export const instant = true
                |                        ^",
                 "stack": [
                   "instant app/with-root-suspense/explicit-true/page.tsx (7:24)",
                   "Set.forEach <anonymous>",
                 ],
               },
             ],
             "description": "Next.js encountered uncached data during a navigation.",
             "environmentLabel": "Server",
             "label": "Instant",
             "source": "app/with-root-suspense/explicit-true/page.tsx (10:19) @ Page
           > 10 |   await connection()
                |                   ^",
             "stack": [
               "Page app/with-root-suspense/explicit-true/page.tsx (10:19)",
             ],
           }
          `
          )
        })

        test('explicit-warning page: instant redbox in dev', async ({ browser }) => {
          await openPage(browser, next, '/with-root-suspense/explicit-warning')
          await expectInlineSnapshot(
            await getInstantInsight(browser),
            `
           {
             "cause": [
               {
                 "label": "Caused by: Instant Validation",
                 "source": "app/with-root-suspense/explicit-warning/page.tsx (6:24) @ instant
           > 6 | export const instant = { level: 'warning' as const }
               |                        ^",
                 "stack": [
                   "instant app/with-root-suspense/explicit-warning/page.tsx (6:24)",
                   "Set.forEach <anonymous>",
                 ],
               },
             ],
             "description": "Next.js encountered uncached data during a navigation.",
             "environmentLabel": "Server",
             "label": "Instant",
             "source": "app/with-root-suspense/explicit-warning/page.tsx (9:19) @ Page
           >  9 |   await connection()
                |                   ^",
             "stack": [
               "Page app/with-root-suspense/explicit-warning/page.tsx (9:19)",
             ],
           }
          `
          )
        })
      })
    } else {
      test.describe('build', () => {
        test('bare page: no instant validation markers', async () => {
          const result = await prerender('/with-root-suspense/bare')
          expectBuildValidationSkipped(result)
        })

        test('explicit-true page: build skips validation (opt-in level falls back to warning)', async () => {
          const result = await prerender('/with-root-suspense/explicit-true')
          expectBuildValidationSkipped(result)
        })

        test('explicit-warning page: build skips validation (warning is dev-only)', async () => {
          const result = await prerender('/with-root-suspense/explicit-warning')
          expectBuildValidationSkipped(result)
        })

        test('explicit-error page: instant validation runs and fails the build', async () => {
          const result = await prerender('/with-root-suspense/explicit-error')
          await expectInlineSnapshot(
            extractBuildValidationError(result.cliOutput),
            `
           "Error: Route "/with-root-suspense/explicit-error": Next.js encountered uncached data during prerendering or a navigation.

           \`fetch(...)\` or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

           Ways to fix this:
             - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
             - [cache] Cache the data access with \`"use cache"\` (does not apply to \`connection()\`)
             - [block] Set \`export const instant = false\` to allow a blocking route

           Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
               at a (<anonymous>)
               at body (<anonymous>)
               at html (<anonymous>)
           Build-time instant validation failed for route "/with-root-suspense/explicit-error".
           To get a more detailed stack trace and pinpoint the issue, try one of the following:
             - Start the app in development mode by running \`next dev\`, then open "/with-root-suspense/explicit-error" in your browser to investigate the error.
             - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
           Stopping prerender due to instant validation errors."
          `
          )
          expect(result.exitCode).not.toBe(0)
        })
      })
    }
  })

  test.describe('without-root-suspense', () => {
    if (isNextDev) {
      test.describe('dev', () => {
        test('bare page: static-shell error surfaces but is not labelled Instant', async ({
          browser,
        }) => {
          await openPage(browser, next, '/without-root-suspense/bare')
          // Static-shell validation surfaces an error here because the
          // layout has no Suspense to catch the runtime data accessed at
          // the top of the page. The captured snapshot should NOT contain
          // the "Instant" label — that's the proof that instant validation
          // did not run under 'manual-warning'.
          await expectInlineSnapshot(
            await getInstantInsight(browser),
            `
           {
             "description": "Next.js encountered uncached data during prerendering.",
             "environmentLabel": "Server",
             "label": "Blocking Route",
             "source": "app/without-root-suspense/bare/page.tsx (10:19) @ Page
           > 10 |   await connection()
                |                   ^",
             "stack": [
               "Page app/without-root-suspense/bare/page.tsx (10:19)",
             ],
           }
          `
          )
        })

        test('explicit-error page: instant redbox surfaces (instant subsumes static-shell when active)', async ({
          browser,
        }) => {
          await openPage(browser, next, '/without-root-suspense/explicit-error')
          await expectInlineSnapshot(
            await getInstantInsight(browser),
            `
           {
             "description": "Next.js encountered uncached data during prerendering.",
             "environmentLabel": "Server",
             "label": "Blocking Route",
             "source": "app/without-root-suspense/explicit-error/page.tsx (11:19) @ Page
           > 11 |   await connection()
                |                   ^",
             "stack": [
               "Page app/without-root-suspense/explicit-error/page.tsx (11:19)",
             ],
           }
          `
          )
        })

        test('explicit-true page: instant redbox surfaces in dev', async ({ browser }) => {
          await openPage(browser, next, '/without-root-suspense/explicit-true')
          await expectInlineSnapshot(
            await getInstantInsight(browser),
            `
           {
             "description": "Next.js encountered uncached data during prerendering.",
             "environmentLabel": "Server",
             "label": "Blocking Route",
             "source": "app/without-root-suspense/explicit-true/page.tsx (11:19) @ Page
           > 11 |   await connection()
                |                   ^",
             "stack": [
               "Page app/without-root-suspense/explicit-true/page.tsx (11:19)",
             ],
           }
          `
          )
        })

        test('explicit-warning page: instant redbox surfaces in dev', async ({ browser }) => {
          await openPage(browser, next, '/without-root-suspense/explicit-warning')
          await expectInlineSnapshot(
            await getInstantInsight(browser),
            `
           {
             "description": "Next.js encountered uncached data during prerendering.",
             "environmentLabel": "Server",
             "label": "Blocking Route",
             "source": "app/without-root-suspense/explicit-warning/page.tsx (10:19) @ Page
           > 10 |   await connection()
                |                   ^",
             "stack": [
               "Page app/without-root-suspense/explicit-warning/page.tsx (10:19)",
             ],
           }
          `
          )
        })
      })
    } else {
      test.describe('build', () => {
        // In build mode, cacheComponents' static-shell prerender catches the
        // empty-shell first and fails the build before instant validation
        // gets a chance to run. The build exits non-zero, but the failure
        // is NOT from instant validation: no `<VALIDATION_MESSAGE>` markers,
        // no "Build-time instant validation failed" text. The
        // `getPrerenderOutput` snapshot captures the actual error format —
        // it should be a static-shell prerender error, distinct from the
        // instant validation error captured in `with-root-suspense`.

        function expectBuildFailedWithoutInstantValidation(result: {
          cliOutput: string
          exitCode: number | NodeJS.Signals
        }) {
          expect(parseValidationMessages(result.cliOutput)).toHaveLength(0)
          expect(result.cliOutput).not.toContain('Build-time instant validation failed')
          expect(result.exitCode).not.toBe(0)
        }

        test('bare page: build fails with static-shell error, not instant', async () => {
          const result = await prerender('/without-root-suspense/bare')
          expectBuildFailedWithoutInstantValidation(result)
          await expectInlineSnapshot(
            getPrerenderOutput(result.cliOutput, { isMinified: true }),
            `
           "Error: Route "/without-root-suspense/bare": Next.js encountered uncached or runtime data during prerendering.

           \`fetch(...)\`, \`cookies()\`, \`headers()\`, \`params\`, \`searchParams\`, or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

           Ways to fix this:
             - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
             - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
             - [block] Set \`export const instant = false\` to allow a blocking route

           Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
               at body (<anonymous>)
               at html (<anonymous>)
           To get a more detailed stack trace and pinpoint the issue, try one of the following:
             - Start the app in development mode by running \`next dev\`, then open "/without-root-suspense/bare" in your browser to investigate the error.
             - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
           Error occurred prerendering page "/without-root-suspense/bare". Read more: https://nextjs.org/docs/messages/prerender-error
           Export encountered an error on /without-root-suspense/bare/page: /without-root-suspense/bare, exiting the build."
          `
          )
        })

        test('explicit-true page: build fails with static-shell error, not instant', async () => {
          const result = await prerender('/without-root-suspense/explicit-true')
          expectBuildFailedWithoutInstantValidation(result)
          await expectInlineSnapshot(
            getPrerenderOutput(result.cliOutput, { isMinified: true }),
            `
           "Error: Route "/without-root-suspense/explicit-true": Next.js encountered uncached or runtime data during prerendering.

           \`fetch(...)\`, \`cookies()\`, \`headers()\`, \`params\`, \`searchParams\`, or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

           Ways to fix this:
             - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
             - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
             - [block] Set \`export const instant = false\` to allow a blocking route

           Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
               at body (<anonymous>)
               at html (<anonymous>)
           To get a more detailed stack trace and pinpoint the issue, try one of the following:
             - Start the app in development mode by running \`next dev\`, then open "/without-root-suspense/explicit-true" in your browser to investigate the error.
             - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
           Error occurred prerendering page "/without-root-suspense/explicit-true". Read more: https://nextjs.org/docs/messages/prerender-error
           Export encountered an error on /without-root-suspense/explicit-true/page: /without-root-suspense/explicit-true, exiting the build."
          `
          )
        })

        test('explicit-warning page: build fails with static-shell error, not instant', async () => {
          const result = await prerender('/without-root-suspense/explicit-warning')
          expectBuildFailedWithoutInstantValidation(result)
          await expectInlineSnapshot(
            getPrerenderOutput(result.cliOutput, { isMinified: true }),
            `
           "Error: Route "/without-root-suspense/explicit-warning": Next.js encountered uncached or runtime data during prerendering.

           \`fetch(...)\`, \`cookies()\`, \`headers()\`, \`params\`, \`searchParams\`, or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

           Ways to fix this:
             - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
             - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
             - [block] Set \`export const instant = false\` to allow a blocking route

           Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
               at body (<anonymous>)
               at html (<anonymous>)
           To get a more detailed stack trace and pinpoint the issue, try one of the following:
             - Start the app in development mode by running \`next dev\`, then open "/without-root-suspense/explicit-warning" in your browser to investigate the error.
             - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
           Error occurred prerendering page "/without-root-suspense/explicit-warning". Read more: https://nextjs.org/docs/messages/prerender-error
           Export encountered an error on /without-root-suspense/explicit-warning/page: /without-root-suspense/explicit-warning, exiting the build."
          `
          )
        })

        test('explicit-error page: build fails with static-shell error, not instant', async () => {
          // Even with `instant = { level: 'experimental-error' }`, the build
          // fails at the prerender step (empty static shell) before the
          // instant validation pipeline runs. The error reported is the
          // static-shell error, not "Build-time instant validation failed".
          const result = await prerender('/without-root-suspense/explicit-error')
          expectBuildFailedWithoutInstantValidation(result)
          await expectInlineSnapshot(
            getPrerenderOutput(result.cliOutput, { isMinified: true }),
            `
           "Error: Route "/without-root-suspense/explicit-error": Next.js encountered uncached or runtime data during prerendering.

           \`fetch(...)\`, \`cookies()\`, \`headers()\`, \`params\`, \`searchParams\`, or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

           Ways to fix this:
             - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
             - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
             - [block] Set \`export const instant = false\` to allow a blocking route

           Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
               at body (<anonymous>)
               at html (<anonymous>)
           To get a more detailed stack trace and pinpoint the issue, try one of the following:
             - Start the app in development mode by running \`next dev\`, then open "/without-root-suspense/explicit-error" in your browser to investigate the error.
             - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
           Error occurred prerendering page "/without-root-suspense/explicit-error". Read more: https://nextjs.org/docs/messages/prerender-error
           Export encountered an error on /without-root-suspense/explicit-error/page: /without-root-suspense/explicit-error, exiting the build."
          `
          )
        })
      })
    }
  })
})
