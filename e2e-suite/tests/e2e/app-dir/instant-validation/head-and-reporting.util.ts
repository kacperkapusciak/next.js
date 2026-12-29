import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { expectInlineSnapshot } from '../../../../support/overlay.ts'
import {
  expectNoBuildValidationErrors,
  extractBuildValidationError,
  expectBuildValidationSkipped,
  type InstantValidationCaseContext,
} from './harness.util.ts'

export function registerHeadAndReportingTests(
  ctx: InstantValidationCaseContext,
  group: 'all' | 'prefetch' | 'blocking-and-reporting'
) {
  const { isNextDev, navigateTo, expectNoDevValidationErrors, getInstantInsight, prerender } = ctx

  function registerHeadPrefetchTests() {
    test('valid - runtime prefetch - dynamic generateMetadata does not block navigation', async ({
      browser,
    }) => {
      if (isNextDev) {
        // Metadata streams and does not block navigation, so it can access
        // dynamic data without failing validation.
        await navigateTo(browser, '/suspense-in-root/head/valid-dynamic-metadata-in-runtime')
        await expectNoDevValidationErrors(browser, await browser.url())
      } else {
        const result = await prerender('/suspense-in-root/head/valid-dynamic-metadata-in-runtime')
        expectNoBuildValidationErrors(result)
      }
    })

    test('valid - static prefetch - runtime generateMetadata does not block navigation', async ({
      browser,
    }) => {
      if (isNextDev) {
        // Metadata streams and does not block navigation, so it can access
        // runtime data without failing validation.
        await navigateTo(browser, '/suspense-in-root/head/valid-runtime-metadata-in-static')
        await expectNoDevValidationErrors(browser, await browser.url())
      } else {
        const result = await prerender('/suspense-in-root/head/valid-runtime-metadata-in-static')
        expectNoBuildValidationErrors(result)
      }
    })

    test('invalid - shell prefetch - URL data in generateViewport blocks navigation', async ({
      browser,
    }) => {
      if (isNextDev) {
        // if generateViewport uses runtime data and we use a static prefetch,
        // we won't have it available when navigating, so we'll block and should fail validation.
        await navigateTo(browser, '/suspense-in-root/head/invalid-runtime-viewport-in-static')
        await expectInlineSnapshot(
          await getInstantInsight(browser),
          `
         {
           "cause": [
             {
               "label": "Caused by: Instant Validation",
               "source": "app/suspense-in-root/head/invalid-runtime-viewport-in-static/page.tsx (9:24) @ instant
         >  9 | export const instant = { level: 'experimental-error' }
              |                        ^",
               "stack": [
                 "instant app/suspense-in-root/head/invalid-runtime-viewport-in-static/page.tsx (9:24)",
                 "Set.forEach <anonymous>",
               ],
             },
           ],
           "description": "Next.js encountered URL data in generateViewport().",
           "environmentLabel": "Server",
           "label": "Blocking Route",
           "source": "app/suspense-in-root/head/invalid-runtime-viewport-in-static/page.tsx (16:3) @ Module.generateViewport
         > 16 |   await searchParams
              |   ^",
           "stack": [
             "Module.generateViewport app/suspense-in-root/head/invalid-runtime-viewport-in-static/page.tsx (16:3)",
           ],
         }
        `
        )
      } else {
        const result = await prerender('/suspense-in-root/head/invalid-runtime-viewport-in-static')
        await expectInlineSnapshot(
          extractBuildValidationError(result.cliOutput),
          `
         "Error: Route "/suspense-in-root/head/invalid-runtime-viewport-in-static": Next.js encountered URL data in \`generateViewport()\`.

         \`params\` or \`searchParams\` in \`generateViewport()\` prevents the page from being prerendered, leading to a slower user experience.

         Ways to fix this:
           - [static] Use a static viewport export instead of \`generateViewport()\`
           - [block] Set \`export const instant = false\` to allow a blocking route

         Learn more: https://nextjs.org/docs/messages/blocking-prerender-viewport-runtime
             at ignore-listed frames
         Build-time instant validation failed for route "/suspense-in-root/head/invalid-runtime-viewport-in-static".
         To get a more detailed stack trace and pinpoint the issue, try one of the following:
           - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/head/invalid-runtime-viewport-in-static" in your browser to investigate the error.
           - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
         Stopping prerender due to instant validation errors."
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('invalid - runtime prefetch - dynamic viewport blocks navigation', async ({ browser }) => {
      if (isNextDev) {
        // if generateViewport uses dynamic data and we use a runtime prefetch,
        // we won't have it available when navigating, so we'll block and should fail validation.
        await navigateTo(browser, '/suspense-in-root/head/invalid-dynamic-viewport-in-runtime')
        await expectInlineSnapshot(
          await getInstantInsight(browser),
          `
         {
           "cause": [
             {
               "label": "Caused by: Instant Validation",
               "source": "app/suspense-in-root/head/invalid-dynamic-viewport-in-runtime/page.tsx (6:24) @ instant
         > 6 | export const instant = { level: 'experimental-error' }
             |                        ^",
               "stack": [
                 "instant app/suspense-in-root/head/invalid-dynamic-viewport-in-runtime/page.tsx (6:24)",
                 "Set.forEach <anonymous>",
               ],
             },
           ],
           "description": "Next.js encountered uncached data in generateViewport().",
           "environmentLabel": "Server",
           "label": "Blocking Route",
           "source": "app/suspense-in-root/head/invalid-dynamic-viewport-in-runtime/page.tsx (11:19) @ Module.generateViewport
         > 11 |   await connection()
              |                   ^",
           "stack": [
             "Module.generateViewport app/suspense-in-root/head/invalid-dynamic-viewport-in-runtime/page.tsx (11:19)",
           ],
         }
        `
        )
      } else {
        const result = await prerender('/suspense-in-root/head/invalid-dynamic-viewport-in-runtime')
        await expectInlineSnapshot(
          extractBuildValidationError(result.cliOutput),
          `
         "Error: Route "/suspense-in-root/head/invalid-dynamic-viewport-in-runtime": Next.js encountered uncached data in \`generateViewport()\`.

         \`fetch(...)\` or \`connection()\` in \`generateViewport()\` prevents the page from being prerendered, leading to a slower user experience.

         Ways to fix this:
           - [cache] Cache the viewport data with \`"use cache"\` in \`generateViewport()\` (does not apply to \`connection()\`)
           - [block] Set \`export const instant = false\` to allow a blocking route

         Learn more: https://nextjs.org/docs/messages/blocking-prerender-viewport-dynamic
             at ignore-listed frames
         Build-time instant validation failed for route "/suspense-in-root/head/invalid-dynamic-viewport-in-runtime".
         To get a more detailed stack trace and pinpoint the issue, try one of the following:
           - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/head/invalid-dynamic-viewport-in-runtime" in your browser to investigate the error.
           - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
         Stopping prerender due to instant validation errors."
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('valid - runtime prefetch - runtime generateViewport does not block navigation', async ({
      browser,
    }) => {
      if (isNextDev) {
        // if generateViewport uses runtime data and we use a runtime prefetch,
        // we'll have it available when navigating, so we won't block and validation should succeed.
        await navigateTo(browser, '/suspense-in-root/head/valid-runtime-viewport-in-runtime')
        await expectNoDevValidationErrors(browser, await browser.url())
      } else {
        const result = await prerender('/suspense-in-root/head/valid-runtime-viewport-in-runtime')
        expectNoBuildValidationErrors(result)
      }
    })
  }

  test.describe('head', () => {
    if (group !== 'blocking-and-reporting') registerHeadPrefetchTests()
    if (group === 'prefetch') return

    test('valid - blocking layout - dynamic viewport is allowed to block', async ({ browser }) => {
      if (isNextDev) {
        // if generateViewport uses dynamic data, it'll always block regardless of prefetching.
        // however, this is valid if the page opts into blocking via `instant = false`.
        await navigateTo(browser, '/suspense-in-root/head/valid-dynamic-viewport-in-blocking')
        await expectNoDevValidationErrors(browser, await browser.url())
      } else {
        const result = await prerender('/suspense-in-root/head/valid-dynamic-viewport-in-blocking')
        // The only way to allow this is to have `instant = false` on the page,
        // and no assertions in layouts above -- they can't pass because a dynamic
        // generateViewport will always block the navigation.
        // This test is just here to ensure this behavior doesn't break.
        expectBuildValidationSkipped(result)
      }
    })

    test('invalid - blocking page inside static - dynamic viewport is not allowed to block', async ({
      browser,
    }) => {
      if (isNextDev) {
        // if generateViewport uses dynamic data, it'll always block regardless of prefetching.
        // this can be allowed if a page opts into blocking. but if it violates a static
        // assertion on the parent layout, it should still fail.
        await navigateTo(
          browser,
          '/suspense-in-root/head/invalid-dynamic-viewport-in-blocking-inside-static'
        )
        // TODO(instant-validation): why aren't we pointing to `await connection()` here?
        await expectInlineSnapshot(
          await getInstantInsight(browser),
          `
         {
           "cause": [
             {
               "label": "Caused by: Instant Validation",
               "source": "app/suspense-in-root/head/invalid-dynamic-viewport-in-blocking-inside-static/layout.tsx (3:24) @ instant
         > 3 | export const instant = { level: 'experimental-error' }
             |                        ^",
               "stack": [
                 "instant app/suspense-in-root/head/invalid-dynamic-viewport-in-blocking-inside-static/layout.tsx (3:24)",
                 "Set.forEach <anonymous>",
               ],
             },
           ],
           "description": "Next.js encountered uncached data in generateViewport().",
           "environmentLabel": "Server",
           "label": "Blocking Route",
           "source": "app/suspense-in-root/head/invalid-dynamic-viewport-in-blocking-inside-static/page.tsx (7:19) @ Module.generateViewport
         >  7 |   await connection()
              |                   ^",
           "stack": [
             "Module.generateViewport app/suspense-in-root/head/invalid-dynamic-viewport-in-blocking-inside-static/page.tsx (7:19)",
           ],
         }
        `
        )
      } else {
        const result = await prerender(
          '/suspense-in-root/head/invalid-dynamic-viewport-in-blocking-inside-static'
        )
        await expectInlineSnapshot(
          extractBuildValidationError(result.cliOutput),
          `
         "Error: Route "/suspense-in-root/head/invalid-dynamic-viewport-in-blocking-inside-static": Next.js encountered uncached data in \`generateViewport()\`.

         \`fetch(...)\` or \`connection()\` in \`generateViewport()\` prevents the page from being prerendered, leading to a slower user experience.

         Ways to fix this:
           - [cache] Cache the viewport data with \`"use cache"\` in \`generateViewport()\` (does not apply to \`connection()\`)
           - [block] Set \`export const instant = false\` to allow a blocking route

         Learn more: https://nextjs.org/docs/messages/blocking-prerender-viewport-dynamic
             at ignore-listed frames
         Build-time instant validation failed for route "/suspense-in-root/head/invalid-dynamic-viewport-in-blocking-inside-static".
         To get a more detailed stack trace and pinpoint the issue, try one of the following:
           - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/head/invalid-dynamic-viewport-in-blocking-inside-static" in your browser to investigate the error.
           - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
         Stopping prerender due to instant validation errors."
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })
  })

  if (group === 'prefetch') return

  test.describe('multi-depth fallback deferral', () => {
    // The validation outer loop iterates from deepest configured depth
    // to shallowest. When the deepest iteration only produces a missing-
    // boundary fallback (i.e., the configured boundary didn't render and
    // there were no thrown errors), that fallback should be deferred so
    // a real error from a shallower depth can win. If no shallower depth
    // surfaces a real error, the deferred fallback eventually surfaces
    // so the user is still made aware that validation didn't complete.

    test('surfaces deferred fallback when no shallower depth has a real error', async ({
      browser,
    }) => {
      // Outer layout has instant and validates cleanly. Inner
      // page has instant but its parent layout drops {children},
      // so the inner boundary can't render. Without the deferral, we'd
      // bail out after the deepest iteration; with deferral, the outer
      // iteration runs cleanly and the deferred fallback then surfaces.
      if (isNextDev) {
        await navigateTo(browser, '/suspense-in-root/static/multi-depth-deferred-fallback/inner')
        await expectInlineSnapshot(
          await getInstantInsight(browser),
          `
           {
             "description": "Next.js could not validate that a segment in your UI has instant navigation.",
             "environmentLabel": "Server",
             "label": "Instant",
             "source": "/suspense-in-root/static/multi-depth-deferred-fallback/inner
           │
           │ ├─ suspense-in-root/
           │ │  ├─ static/
           │ │  │  ├─ multi-depth-deferred-fallback/
           │ │  │  │  ├─ inner/
           │             └─ page.tsx ← not reached during validation
           │",
             "stack": [],
           }
          `
        )
      } else {
        const result = await prerender(
          '/suspense-in-root/static/multi-depth-deferred-fallback/inner'
        )
        await expectInlineSnapshot(
          extractBuildValidationError(result.cliOutput),
          `
         "Error: Route "/suspense-in-root/static/multi-depth-deferred-fallback/inner": Could not validate that a segment in your UI has instant navigation.

         Next.js did not reach part of the route during its validation render. The route can still render normally.

         Affected segment:
           app/suspense-in-root/static/multi-depth-deferred-fallback/inner/page.tsx

         Ways to fix this:
           - [render] Render the segment
           - [ignore] Set \`export const instant = false\` in the listed page or layout to skip validation for that segment

         Learn more: https://nextjs.org/docs/messages/instant-unrendered-segment
             at ignore-listed frames
         Build-time instant validation failed for route "/suspense-in-root/static/multi-depth-deferred-fallback/inner".
         To get a more detailed stack trace and pinpoint the issue, try one of the following:
           - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/static/multi-depth-deferred-fallback/inner" in your browser to investigate the error.
           - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
         Stopping prerender due to instant validation errors."
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })
  })

  test.describe('unrendered segment file reporting', () => {
    test('reports the shallowest unrendered file, not the configured file', async ({ browser }) => {
      // Config is on inter/inner/page.tsx. The shallowest boundary
      // iteration lands at test-firstmod, and inter/layout.tsx is the
      // first child mod that didn't render — not the configured page,
      // and not test-firstmod/layout.tsx (which DID render but dropped
      // its children).
      if (isNextDev) {
        await navigateTo(browser, '/suspense-in-root/static/test-firstmod/inter/inner')
        await expectInlineSnapshot(
          await getInstantInsight(browser),
          `
           {
             "description": "Next.js could not validate that a segment in your UI has instant navigation.",
             "environmentLabel": "Server",
             "label": "Instant",
             "source": "/suspense-in-root/static/test-firstmod/inter/inner
           │
           │ ├─ suspense-in-root/
           │ │  ├─ static/
           │ │  │  ├─ test-firstmod/
           │ │  │  │  ├─ inter/
           │             └─ layout.tsx ← not reached during validation
           │",
             "stack": [],
           }
          `
        )
      } else {
        const result = await prerender('/suspense-in-root/static/test-firstmod/inter/inner')
        await expectInlineSnapshot(
          extractBuildValidationError(result.cliOutput),
          `
         "Error: Route "/suspense-in-root/static/test-firstmod/inter/inner": Could not validate that a segment in your UI has instant navigation.

         Next.js did not reach part of the route during its validation render. The route can still render normally.

         Affected segment:
           app/suspense-in-root/static/test-firstmod/inter/layout.tsx

         Ways to fix this:
           - [render] Render the segment
           - [ignore] Set \`export const instant = false\` in the listed page or layout to skip validation for that segment

         Learn more: https://nextjs.org/docs/messages/instant-unrendered-segment
             at ignore-listed frames
         Build-time instant validation failed for route "/suspense-in-root/static/test-firstmod/inter/inner".
         To get a more detailed stack trace and pinpoint the issue, try one of the following:
           - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/static/test-firstmod/inter/inner" in your browser to investigate the error.
           - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
         Stopping prerender due to instant validation errors."
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('reports the boundary segment layout when multiple slots are dropped', async ({
      browser,
    }) => {
      // Layout drops both {children} and {sidebar}. Both have
      // configured pages, but only one boundary id is created (at
      // the segment level, covering all slots). The reported file is
      // the boundary segment's own layout — the nearest mod to the
      // boundary placement.
      if (isNextDev) {
        await navigateTo(browser, '/suspense-in-root/static/test-multi-unrendered')
        await expectInlineSnapshot(
          await getInstantInsight(browser),
          `
           {
             "description": "Next.js could not validate that a segment in your UI has instant navigation.",
             "environmentLabel": "Server",
             "label": "Instant",
             "source": "/suspense-in-root/static/test-multi-unrendered
           │
           │ ├─ suspense-in-root/
           │ │  ├─ static/
           │ │  │  ├─ test-multi-unrendered/
           │ │  │  │  ├─ @sidebar/
           │ │  │  │  │  └─ page.tsx ← not reached during validation
           │          └─ page.tsx ← not reached during validation
           │",
             "stack": [],
           }
          `
        )
      } else {
        const result = await prerender('/suspense-in-root/static/test-multi-unrendered')
        await expectInlineSnapshot(
          extractBuildValidationError(result.cliOutput),
          `
         "Error: Route "/suspense-in-root/static/test-multi-unrendered": Could not validate that a segment in your UI has instant navigation.

         Next.js did not reach part of the route during its validation render. The route can still render normally.

         Affected segments:
           app/suspense-in-root/static/test-multi-unrendered/@sidebar/page.tsx
           app/suspense-in-root/static/test-multi-unrendered/page.tsx

         Ways to fix this:
           - [render] Render the segment
           - [ignore] Set \`export const instant = false\` in the listed page or layout to skip validation for that segment

         Learn more: https://nextjs.org/docs/messages/instant-unrendered-segment
             at ignore-listed frames
         Build-time instant validation failed for route "/suspense-in-root/static/test-multi-unrendered".
         To get a more detailed stack trace and pinpoint the issue, try one of the following:
           - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/static/test-multi-unrendered" in your browser to investigate the error.
           - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
         Stopping prerender due to instant validation errors."
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })
  })
}

export function registerValidationOptOutTests(ctx: InstantValidationCaseContext) {
  const { isNextDev, navigateTo, expectNoDevValidationErrors, getInstantInsight, prerender } = ctx

  test.describe('disabling validation', () => {
    test('in a layout', async ({ browser }) => {
      if (isNextDev) {
        await navigateTo(browser, '/suspense-in-root/disable-validation/in-layout')
        await expectNoDevValidationErrors(browser, await browser.url())
      } else {
        const result = await prerender('/suspense-in-root/disable-validation/in-layout')
        expectBuildValidationSkipped(result)
      }
    })

    test('in a page', async ({ browser }) => {
      if (isNextDev) {
        await navigateTo(browser, '/suspense-in-root/disable-validation/in-page')
        await expectNoDevValidationErrors(browser, await browser.url())
      } else {
        const result = await prerender('/suspense-in-root/disable-validation/in-page')
        expectBuildValidationSkipped(result)
      }
    })

    test('in a page with a parent that has a config', async ({ browser }) => {
      if (isNextDev) {
        await navigateTo(browser, '/suspense-in-root/disable-validation/in-page-with-outer')
        await expectNoDevValidationErrors(browser, await browser.url())
      } else {
        const result = await prerender('/suspense-in-root/disable-validation/in-page-with-outer')
        expectBuildValidationSkipped(result)
      }
    })

    test('disabling dev validation', async ({ browser }) => {
      if (isNextDev) {
        await navigateTo(browser, '/suspense-in-root/disable-validation/disable-dev')
        await expectNoDevValidationErrors(browser, await browser.url())
      } else {
        const result = await prerender('/suspense-in-root/disable-validation/disable-dev')
        await expectInlineSnapshot(
          extractBuildValidationError(result.cliOutput),
          `
         "Error: Route "/suspense-in-root/disable-validation/disable-dev": Next.js encountered uncached data during prerendering or a navigation.

         \`fetch(...)\` or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

         Ways to fix this:
           - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
           - [cache] Cache the data access with \`"use cache"\` (does not apply to \`connection()\`)
           - [block] Set \`export const instant = false\` to allow a blocking route

         Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
             at body (<anonymous>)
             at html (<anonymous>)
             at a (<anonymous>)
         Build-time instant validation failed for route "/suspense-in-root/disable-validation/disable-dev".
         To get a more detailed stack trace and pinpoint the issue, try one of the following:
           - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/disable-validation/disable-dev" in your browser to investigate the error.
           - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
         Stopping prerender due to instant validation errors."
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('disabling build validation', async ({ browser }) => {
      if (isNextDev) {
        await navigateTo(browser, '/suspense-in-root/disable-validation/disable-build')
        await expectInlineSnapshot(
          await getInstantInsight(browser),
          `
         {
           "cause": [
             {
               "label": "Caused by: Instant Validation",
               "source": "app/suspense-in-root/disable-validation/disable-build/page.tsx (3:24) @ instant
         > 3 | export const instant = {
             |                        ^",
               "stack": [
                 "instant app/suspense-in-root/disable-validation/disable-build/page.tsx (3:24)",
                 "Set.forEach <anonymous>",
               ],
             },
           ],
           "description": "Next.js encountered uncached data during a navigation.",
           "environmentLabel": "Server",
           "label": "Instant",
           "source": "app/suspense-in-root/disable-validation/disable-build/page.tsx (9:19) @ Page
         >  9 |   await connection()
              |                   ^",
           "stack": [
             "Page app/suspense-in-root/disable-validation/disable-build/page.tsx (9:19)",
           ],
         }
        `
        )
      } else {
        const result = await prerender('/suspense-in-root/disable-validation/disable-build')
        expectBuildValidationSkipped(result)
      }
    })
  })
}

type NonAppShellValidationGroup = 'all' | 'routes' | 'short-stale-cache' | 'short-expire-cache'

export function registerNonAppShellValidationTests(
  ctx: InstantValidationCaseContext,
  group: NonAppShellValidationGroup
) {
  const {
    isNextDev,
    navigateTo,
    warmCachesAndNavigateTo,
    restartDevServerToEnsureColdCaches,
    expectNoDevValidationErrors,
    getInstantInsight,
    prerender,
  } = ctx

  function registerRoutes() {
    test('valid - unguarded static params', async ({ browser }) => {
      if (isNextDev) {
        await navigateTo(
          browser,
          '/suspense-in-root/non-app-shell/valid-unguarded-static-params/123'
        )
        await expectNoDevValidationErrors(browser, await browser.url())
      } else {
        const result = await prerender(
          '/suspense-in-root/non-app-shell/valid-unguarded-static-params/[slug]'
        )
        expectNoBuildValidationErrors(result)
      }
    })
    test('valid - unguarded navigation', async ({ browser }) => {
      if (isNextDev) {
        await navigateTo(browser, '/suspense-in-root/non-app-shell/valid-unguarded-navigation')
        await expectNoDevValidationErrors(browser, await browser.url())
      } else {
        const result = await prerender('/suspense-in-root/non-app-shell/valid-unguarded-navigation')
        expectNoBuildValidationErrors(result)
      }
    })
    test('valid - unguarded prefetch', async ({ browser }) => {
      if (isNextDev) {
        await navigateTo(browser, '/suspense-in-root/non-app-shell/valid-unguarded-prefetch')
        await expectNoDevValidationErrors(browser, await browser.url())
      } else {
        const result = await prerender('/suspense-in-root/non-app-shell/valid-unguarded-prefetch')
        expectNoBuildValidationErrors(result)
      }
    })
  }

  test.describe('non-app shell validation', () => {
    if (group === 'all' || group === 'routes') {
      registerRoutes()
    }
    if (group === 'routes') return

    test.describe('excluded caches', () => {
      if (group === 'all' || group === 'short-stale-cache') {
        registerShortStaleCache()
      }
      if (group === 'all' || group === 'short-expire-cache') {
        registerShortExpireCache()
      }
    })

    function registerShortStaleCache() {
      test.describe('valid - unguarded cache with a shorter-than-shell staleTime', () => {
        // Caches with `stale < MIN_SHELL_STALE` are allowed in static prerenders.
        // Without Partial Prefetching, we don't use shells, so shell-related properties
        // do not matter.
        test.beforeEach(async () => {
          await restartDevServerToEnsureColdCaches()
        })
        const route = '/suspense-in-root/non-app-shell/valid-unguarded-non-shell-cache'

        test('with cold caches', async ({ browser }) => {
          if (isNextDev) {
            await navigateTo(browser, route)
            await expectNoDevValidationErrors(browser, await browser.url())
          } else {
            const result = await prerender(route)
            expectNoBuildValidationErrors(result)
          }
        })
        if (isNextDev) {
          test('with warm caches', async ({ browser }) => {
            await warmCachesAndNavigateTo(browser, route)
            await expectNoDevValidationErrors(browser, await browser.url())
          })
        }
      })
    }

    function registerShortExpireCache() {
      test.describe('invalid - unguarded non-prerenderable cache with short expire', () => {
        // Caches with `expire < MIN_PRERENDERABLE_EXPIRE` are not allowed
        // in static prerenders.

        // TODO(app-shells): We currently report these caches as runtime data.
        // The suggested fixes might be confusing, because they don't mention
        // that increasing `expire` would help.

        test.beforeEach(async () => {
          await restartDevServerToEnsureColdCaches()
        })

        const route = '/suspense-in-root/non-app-shell/invalid-unguarded-non-prerenderable-cache'

        test('with cold caches', async ({ browser }) => {
          if (isNextDev) {
            await navigateTo(browser, route)
            await expectInlineSnapshot(
              await getInstantInsight(browser),
              `
             {
               "cause": [
                 {
                   "label": "Caused by: Instant Validation",
                   "source": "app/suspense-in-root/non-app-shell/invalid-unguarded-non-prerenderable-cache/page.tsx (4:33) @ instant
             > 4 | export const instant: Instant = {
                 |                                 ^",
                   "stack": [
                     "instant app/suspense-in-root/non-app-shell/invalid-unguarded-non-prerenderable-cache/page.tsx (4:33)",
                     "Set.forEach <anonymous>",
                   ],
                 },
               ],
               "description": "Next.js encountered runtime data during a navigation.",
               "environmentLabel": "Server",
               "label": "Instant",
               "source": "app/suspense-in-root/non-app-shell/invalid-unguarded-non-prerenderable-cache/page.tsx (22:9) @ SessionContent
             > 22 |   await nonPrerenderableCache()
                  |         ^",
               "stack": [
                 "SessionContent app/suspense-in-root/non-app-shell/invalid-unguarded-non-prerenderable-cache/page.tsx (22:9)",
                 "Page app/suspense-in-root/non-app-shell/invalid-unguarded-non-prerenderable-cache/page.tsx (16:7)",
               ],
             }
            `
            )
          } else {
            const result = await prerender(route)
            await expectInlineSnapshot(
              extractBuildValidationError(result.cliOutput),
              `
             "Error: Route "/suspense-in-root/non-app-shell/invalid-unguarded-non-prerenderable-cache": Next.js encountered runtime data during prerendering or a navigation.

             \`cookies()\`, \`headers()\`, \`params\`, or \`searchParams\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

             Ways to fix this:
               - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
               - [block] Set \`export const instant = false\` to allow a blocking route

             Learn more: https://nextjs.org/docs/messages/blocking-prerender-runtime
                 at main (<anonymous>)
                 at body (<anonymous>)
                 at html (<anonymous>)
                 at a (<anonymous>)
             Build-time instant validation failed for route "/suspense-in-root/non-app-shell/invalid-unguarded-non-prerenderable-cache".
             To get a more detailed stack trace and pinpoint the issue, try one of the following:
               - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/non-app-shell/invalid-unguarded-non-prerenderable-cache" in your browser to investigate the error.
               - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
             Stopping prerender due to instant validation errors."
            `
            )
            expect(result.exitCode).toBe(1)
          }
        })
        if (isNextDev) {
          test('with warm caches', async ({ browser }) => {
            await warmCachesAndNavigateTo(browser, route)

            await expectInlineSnapshot(
              await getInstantInsight(browser),
              `
             {
               "cause": [
                 {
                   "label": "Caused by: Instant Validation",
                   "source": "app/suspense-in-root/non-app-shell/invalid-unguarded-non-prerenderable-cache/page.tsx (4:33) @ instant
             > 4 | export const instant: Instant = {
                 |                                 ^",
                   "stack": [
                     "instant app/suspense-in-root/non-app-shell/invalid-unguarded-non-prerenderable-cache/page.tsx (4:33)",
                     "Set.forEach <anonymous>",
                   ],
                 },
               ],
               "description": "Next.js encountered runtime data during a navigation.",
               "environmentLabel": "Server",
               "label": "Instant",
               "source": "app/suspense-in-root/non-app-shell/invalid-unguarded-non-prerenderable-cache/page.tsx (22:9) @ SessionContent
             > 22 |   await nonPrerenderableCache()
                  |         ^",
               "stack": [
                 "SessionContent app/suspense-in-root/non-app-shell/invalid-unguarded-non-prerenderable-cache/page.tsx (22:9)",
                 "Page app/suspense-in-root/non-app-shell/invalid-unguarded-non-prerenderable-cache/page.tsx (16:7)",
               ],
             }
            `
            )
          })
        }
      })
    }
  })
}

export function registerBlockingAwaitReportingTests(ctx: InstantValidationCaseContext) {
  const { isNextDev, navigateTo, getInstantInsight, prerender, partialPrefetching } = ctx

  test.describe('validation failures point to the first blocking await', () => {
    test('multiple dynamic awaits in sequence', async ({ browser }) => {
      if (isNextDev) {
        await navigateTo(browser, '/suspense-in-root/blocking-attribution/dynamic-then-dynamic')
        await expectInlineSnapshot(
          await getInstantInsight(browser),
          `
         {
           "cause": [
             {
               "label": "Caused by: Instant Validation",
               "source": "app/suspense-in-root/blocking-attribution/dynamic-then-dynamic/page.tsx (1:24) @ instant
         > 1 | export const instant = { level: 'experimental-error' }
             |                        ^",
               "stack": [
                 "instant app/suspense-in-root/blocking-attribution/dynamic-then-dynamic/page.tsx (1:24)",
                 "Set.forEach <anonymous>",
               ],
             },
           ],
           "description": "Next.js encountered uncached data during a navigation.",
           "environmentLabel": "Server",
           "label": "Instant",
           "source": "app/suspense-in-root/blocking-attribution/dynamic-then-dynamic/page.tsx (16:9) @ loadOuter
         > 16 |   await new Promise((resolve) => setTimeout(resolve)) // 1 (correct)
              |         ^",
           "stack": [
             "loadOuter app/suspense-in-root/blocking-attribution/dynamic-then-dynamic/page.tsx (16:9)",
             "Page app/suspense-in-root/blocking-attribution/dynamic-then-dynamic/page.tsx (4:9)",
           ],
         }
        `
        )
      } else {
        const result = await prerender(
          '/suspense-in-root/blocking-attribution/dynamic-then-dynamic'
        )
        await expectInlineSnapshot(
          extractBuildValidationError(result.cliOutput),
          `
         "Error: Route "/suspense-in-root/blocking-attribution/dynamic-then-dynamic": Next.js encountered uncached data during prerendering or a navigation.

         \`fetch(...)\` or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

         Ways to fix this:
           - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
           - [cache] Cache the data access with \`"use cache"\` (does not apply to \`connection()\`)
           - [block] Set \`export const instant = false\` to allow a blocking route

         Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
             at body (<anonymous>)
             at html (<anonymous>)
             at a (<anonymous>)
         Build-time instant validation failed for route "/suspense-in-root/blocking-attribution/dynamic-then-dynamic".
         To get a more detailed stack trace and pinpoint the issue, try one of the following:
           - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/blocking-attribution/dynamic-then-dynamic" in your browser to investigate the error.
           - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
         Stopping prerender due to instant validation errors."
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('multiple runtime awaits in sequence', async ({ browser }) => {
      if (isNextDev) {
        await navigateTo(browser, '/suspense-in-root/blocking-attribution/runtime-then-runtime')
        if (partialPrefetching) {
          await expectInlineSnapshot(
            await getInstantInsight(browser),
            `
           {
             "cause": [
               {
                 "label": "Caused by: Instant Validation",
                 "source": "app/suspense-in-root/blocking-attribution/runtime-then-runtime/page.tsx (3:33) @ instant
           > 3 | export const instant: Instant = {
               |                                 ^",
                 "stack": [
                   "instant app/suspense-in-root/blocking-attribution/runtime-then-runtime/page.tsx (3:33)",
                   "Set.forEach <anonymous>",
                 ],
               },
             ],
             "description": "Next.js encountered URL data outside of Suspense.",
             "environmentLabel": "Server",
             "label": "Instant",
             "source": "app/suspense-in-root/blocking-attribution/runtime-then-runtime/page.tsx (13:22) @ Page
           > 13 |   await searchParams.then((sp) => sp.foo) // 1 (correct)
                |                      ^",
             "stack": [
               "Promise.then <anonymous>",
               "Page app/suspense-in-root/blocking-attribution/runtime-then-runtime/page.tsx (13:22)",
             ],
           }
          `
          )
        } else {
          await expectInlineSnapshot(
            await getInstantInsight(browser),
            `
           {
             "cause": [
               {
                 "label": "Caused by: Instant Validation",
                 "source": "app/suspense-in-root/blocking-attribution/runtime-then-runtime/page.tsx (3:33) @ instant
           > 3 | export const instant: Instant = {
               |                                 ^",
                 "stack": [
                   "instant app/suspense-in-root/blocking-attribution/runtime-then-runtime/page.tsx (3:33)",
                   "Set.forEach <anonymous>",
                 ],
               },
             ],
             "description": "Next.js encountered runtime data during a navigation.",
             "environmentLabel": "Server",
             "label": "Instant",
             "source": "app/suspense-in-root/blocking-attribution/runtime-then-runtime/page.tsx (13:22) @ Page
           > 13 |   await searchParams.then((sp) => sp.foo) // 1 (correct)
                |                      ^",
             "stack": [
               "Promise.then <anonymous>",
               "Page app/suspense-in-root/blocking-attribution/runtime-then-runtime/page.tsx (13:22)",
             ],
           }
          `
          )
        }
      } else {
        const result = await prerender(
          '/suspense-in-root/blocking-attribution/runtime-then-runtime'
        )
        if (partialPrefetching) {
          await expectInlineSnapshot(
            extractBuildValidationError(result.cliOutput),
            `
           "Error: Route "/suspense-in-root/blocking-attribution/runtime-then-runtime": Next.js encountered URL data during prerendering or a navigation.

           \`params\` or \`searchParams\` accessed outside of \`<Suspense>\` may prevent the navigation from being instant, leading to a slower user experience.

           Ways to fix this:
             - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
             - [block] Set \`export const instant = false\` to allow a blocking route

           Learn more: https://nextjs.org/docs/messages/instant-shell-url-data
               at body (<anonymous>)
               at html (<anonymous>)
               at a (<anonymous>)
           Build-time instant validation failed for route "/suspense-in-root/blocking-attribution/runtime-then-runtime".
           To get a more detailed stack trace and pinpoint the issue, try one of the following:
             - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/blocking-attribution/runtime-then-runtime" in your browser to investigate the error.
             - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
           Stopping prerender due to instant validation errors."
          `
          )
          expect(result.exitCode).toBe(1)
        } else {
          await expectInlineSnapshot(
            extractBuildValidationError(result.cliOutput),
            `
           "Error: Route "/suspense-in-root/blocking-attribution/runtime-then-runtime": Next.js encountered runtime data during prerendering or a navigation.

           \`cookies()\`, \`headers()\`, \`params\`, or \`searchParams\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

           Ways to fix this:
             - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
             - [block] Set \`export const instant = false\` to allow a blocking route

           Learn more: https://nextjs.org/docs/messages/blocking-prerender-runtime
               at body (<anonymous>)
               at html (<anonymous>)
               at a (<anonymous>)
           Build-time instant validation failed for route "/suspense-in-root/blocking-attribution/runtime-then-runtime".
           To get a more detailed stack trace and pinpoint the issue, try one of the following:
             - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/blocking-attribution/runtime-then-runtime" in your browser to investigate the error.
             - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
           Stopping prerender due to instant validation errors."
          `
          )
          expect(result.exitCode).toBe(1)
        }
      }
    })

    test('session data then dynamic data', async ({ browser }) => {
      // TODO(instant-validation): Arguably, we should point to `await cookies()` first,
      // but due to our the discriminated error message strategy we favor holes that are still
      // present in the runtime retry render. This can be confusing if we have runtime and then dynamic data
      // in the same place. At least we can assert that we're pointing to the first await that was blocking in the runtime stage.
      if (isNextDev) {
        await navigateTo(browser, '/suspense-in-root/blocking-attribution/session-then-dynamic')
        await expectInlineSnapshot(
          await getInstantInsight(browser),
          `
         {
           "cause": [
             {
               "label": "Caused by: Instant Validation",
               "source": "app/suspense-in-root/blocking-attribution/session-then-dynamic/page.tsx (4:33) @ instant
         > 4 | export const instant: Instant = { level: 'experimental-error' }
             |                                 ^",
               "stack": [
                 "instant app/suspense-in-root/blocking-attribution/session-then-dynamic/page.tsx (4:33)",
                 "Set.forEach <anonymous>",
               ],
             },
           ],
           "description": "Next.js encountered uncached data during a navigation.",
           "environmentLabel": "Server",
           "label": "Instant",
           "source": "app/suspense-in-root/blocking-attribution/session-then-dynamic/page.tsx (24:9) @ loadInner
         > 24 |   await new Promise((resolve) => setTimeout(resolve)) // 2 (not correct, but expected)
              |         ^",
           "stack": [
             "loadInner app/suspense-in-root/blocking-attribution/session-then-dynamic/page.tsx (24:9)",
             "loadOuter app/suspense-in-root/blocking-attribution/session-then-dynamic/page.tsx (20:9)",
             "Page app/suspense-in-root/blocking-attribution/session-then-dynamic/page.tsx (7:3)",
           ],
         }
        `
        )
      } else {
        const result = await prerender(
          '/suspense-in-root/blocking-attribution/session-then-dynamic'
        )
        await expectInlineSnapshot(
          extractBuildValidationError(result.cliOutput),
          `
         "Error: Route "/suspense-in-root/blocking-attribution/session-then-dynamic": Next.js encountered uncached data during prerendering or a navigation.

         \`fetch(...)\` or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

         Ways to fix this:
           - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
           - [cache] Cache the data access with \`"use cache"\` (does not apply to \`connection()\`)
           - [block] Set \`export const instant = false\` to allow a blocking route

         Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
             at body (<anonymous>)
             at html (<anonymous>)
             at a (<anonymous>)
         Build-time instant validation failed for route "/suspense-in-root/blocking-attribution/session-then-dynamic".
         To get a more detailed stack trace and pinpoint the issue, try one of the following:
           - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/blocking-attribution/session-then-dynamic" in your browser to investigate the error.
           - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
         Stopping prerender due to instant validation errors."
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })
  })
}
