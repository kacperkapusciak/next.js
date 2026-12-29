import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'
import {
  expectBuildValidationSkipped,
  expectNoBuildValidationErrors,
  extractBuildValidationError,
  instantValidationCases,
  NO_VALIDATION_ERRORS_WAIT,
  setupInstantValidation,
  waitForValidation,
} from './harness.util.ts'

type ParallelSlotGroup = 'config' | 'conditional'

export function runParallelSlotTests(source: string, devGroup: ParallelSlotGroup) {
  if (!isNextDev && !isTurbopack) {
    // TODO(instant-validation-build): snapshot tests for webpack
    test.skip('TODO: snapshot tests for webpack', () => {})
    return
  }

  const { next, getCliOutputSinceMark, getInstantInsight, prerender } = setupInstantValidation({
    source,
  })

  async function expectNoDevValidationErrors(browser: Browser, url: string) {
    await waitForValidation(url, getCliOutputSinceMark)
    await overlay(browser).waitForNoErrorToast(NO_VALIDATION_ERRORS_WAIT)
  }

  for (const { isClientNav, description } of instantValidationCases) {
    test.describe(description, () => {
      async function navigateTo(browser: Browser, href: string) {
        if (!isClientNav) {
          await openPage(browser, next, href)
          await browser.locator('main').first().waitFor({ timeout: 5_000 })
          return
        }

        await openPage(browser, next, '/suspense-in-root')
        await browser.locator(`[data-link-type="soft"][href="${href}"]`).first().click()
        await expect
          .poll(() => browser.url(), {
            timeout: 3_000,
            intervals: [100],
            message: 'wait for url to change',
          })
          .toContain(href)
      }

      if (devGroup === 'config') {
        test.describe('config on slot page', () => {
          registerSlotPageCases()
        })
        test.describe('config on children with slot', () => {
          registerChildrenSlotCases()
        })
        test.describe('valid parallel slot configs', () => {
          registerValidSlotCases()
        })
      }
      if (devGroup === 'conditional' || !isNextDev) {
        test.describe('conditional slot rendering', () => {
          registerConditionalSlotCases()
        })
      }

      function registerSlotPageCases() {
        test('catches unsuspended dynamic content in children when config is on slot page', async ({
          browser,
        }) => {
          if (isNextDev) {
            await navigateTo(browser, '/suspense-in-root/parallel/slot-config-only')
            await expectInlineSnapshot(
              await getInstantInsight(browser),
              `
           {
             "cause": [
               {
                 "label": "Caused by: Instant Validation",
                 "source": "app/suspense-in-root/parallel/slot-config-only/@slot/page.tsx (1:24) @ instant
           > 1 | export const instant = { level: 'experimental-error' }
               |                        ^",
                 "stack": [
                   "instant app/suspense-in-root/parallel/slot-config-only/@slot/page.tsx (1:24)",
                   "Set.forEach <anonymous>",
                 ],
               },
             ],
             "description": "Next.js encountered runtime data during a navigation.",
             "environmentLabel": "Server",
             "label": "Instant",
             "source": "app/suspense-in-root/parallel/slot-config-only/page.tsx (4:16) @ ChildrenPage
           > 4 |   await cookies()
               |                ^",
             "stack": [
               "ChildrenPage app/suspense-in-root/parallel/slot-config-only/page.tsx (4:16)",
             ],
           }
          `
            )
          } else {
            const result = await prerender('/suspense-in-root/parallel/slot-config-only')
            await expectInlineSnapshot(
              extractBuildValidationError(result.cliOutput),
              `
           "Error: Route "/suspense-in-root/parallel/slot-config-only": Next.js encountered runtime data during prerendering or a navigation.

           \`cookies()\`, \`headers()\`, \`params\`, or \`searchParams\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

           Ways to fix this:
             - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
             - [block] Set \`export const instant = false\` to allow a blocking route

           Learn more: https://nextjs.org/docs/messages/blocking-prerender-runtime
               at body (<anonymous>)
               at html (<anonymous>)
               at a (<anonymous>)
           Build-time instant validation failed for route "/suspense-in-root/parallel/slot-config-only".
           To get a more detailed stack trace and pinpoint the issue, try one of the following:
             - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/parallel/slot-config-only" in your browser to investigate the error.
             - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
           Stopping prerender due to instant validation errors."
          `
            )
            expect(result.exitCode).toBe(1)
          }
        })

        test('catches unsuspended dynamic content in children when config is on slot layout', async ({
          browser,
        }) => {
          if (isNextDev) {
            await navigateTo(browser, '/suspense-in-root/parallel/slot-layout-config')
            await expectInlineSnapshot(
              await getInstantInsight(browser),
              `
           {
             "cause": [
               {
                 "label": "Caused by: Instant Validation",
                 "source": "app/suspense-in-root/parallel/slot-layout-config/@slot/layout.tsx (3:24) @ instant
           > 3 | export const instant = { level: 'experimental-error' }
               |                        ^",
                 "stack": [
                   "instant app/suspense-in-root/parallel/slot-layout-config/@slot/layout.tsx (3:24)",
                   "Set.forEach <anonymous>",
                 ],
               },
             ],
             "description": "Next.js encountered runtime data during a navigation.",
             "environmentLabel": "Server",
             "label": "Instant",
             "source": "app/suspense-in-root/parallel/slot-layout-config/page.tsx (4:16) @ ChildrenPage
           > 4 |   await cookies()
               |                ^",
             "stack": [
               "ChildrenPage app/suspense-in-root/parallel/slot-layout-config/page.tsx (4:16)",
             ],
           }
          `
            )
          } else {
            const result = await prerender('/suspense-in-root/parallel/slot-layout-config')
            await expectInlineSnapshot(
              extractBuildValidationError(result.cliOutput),
              `
           "Error: Route "/suspense-in-root/parallel/slot-layout-config": Next.js encountered runtime data during prerendering or a navigation.

           \`cookies()\`, \`headers()\`, \`params\`, or \`searchParams\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

           Ways to fix this:
             - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
             - [block] Set \`export const instant = false\` to allow a blocking route

           Learn more: https://nextjs.org/docs/messages/blocking-prerender-runtime
               at body (<anonymous>)
               at html (<anonymous>)
               at a (<anonymous>)
           Build-time instant validation failed for route "/suspense-in-root/parallel/slot-layout-config".
           To get a more detailed stack trace and pinpoint the issue, try one of the following:
             - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/parallel/slot-layout-config" in your browser to investigate the error.
             - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
           Stopping prerender due to instant validation errors."
          `
            )
            expect(result.exitCode).toBe(1)
          }
        })

        test('allows unsuspended runtime content in children when runtime config is on slot page', async ({
          browser,
        }) => {
          // Shell validation uses the runtime shell selected by the @slot branch,
          // so the unsuspended cookies() call in children is allowed here. If this
          // test validates a non-shell prefetch again, @slot's prefetch config
          // must not apply to the sibling children branch, and its cookies() call
          // should be reported as an instant validation violation.
          if (isNextDev) {
            await navigateTo(browser, '/suspense-in-root/parallel/slot-runtime-config')
            await expectNoDevValidationErrors(browser, await browser.url())
          } else {
            const result = await prerender('/suspense-in-root/parallel/slot-runtime-config')
            expectNoBuildValidationErrors(result)
          }
        })
      }

      function registerChildrenSlotCases() {
        test('catches unsuspended dynamic content in slot when config is on children page', async ({
          browser,
        }) => {
          if (isNextDev) {
            await navigateTo(browser, '/suspense-in-root/parallel/children-config-with-slot')
            await expectInlineSnapshot(
              await getInstantInsight(browser),
              `
           {
             "cause": [
               {
                 "label": "Caused by: Instant Validation",
                 "source": "app/suspense-in-root/parallel/children-config-with-slot/page.tsx (1:24) @ instant
           > 1 | export const instant = { level: 'experimental-error' }
               |                        ^",
                 "stack": [
                   "instant app/suspense-in-root/parallel/children-config-with-slot/page.tsx (1:24)",
                   "Set.forEach <anonymous>",
                 ],
               },
             ],
             "description": "Next.js encountered runtime data during a navigation.",
             "environmentLabel": "Server",
             "label": "Instant",
             "source": "app/suspense-in-root/parallel/children-config-with-slot/@slot/page.tsx (4:16) @ SlotPage
           > 4 |   await cookies()
               |                ^",
             "stack": [
               "SlotPage app/suspense-in-root/parallel/children-config-with-slot/@slot/page.tsx (4:16)",
             ],
           }
          `
            )
          } else {
            const result = await prerender('/suspense-in-root/parallel/children-config-with-slot')
            await expectInlineSnapshot(
              extractBuildValidationError(result.cliOutput),
              `
           "Error: Route "/suspense-in-root/parallel/children-config-with-slot": Next.js encountered runtime data during prerendering or a navigation.

           \`cookies()\`, \`headers()\`, \`params\`, or \`searchParams\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

           Ways to fix this:
             - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
             - [block] Set \`export const instant = false\` to allow a blocking route

           Learn more: https://nextjs.org/docs/messages/blocking-prerender-runtime
               at div (<anonymous>)
               at body (<anonymous>)
               at html (<anonymous>)
               at a (<anonymous>)
           Build-time instant validation failed for route "/suspense-in-root/parallel/children-config-with-slot".
           To get a more detailed stack trace and pinpoint the issue, try one of the following:
             - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/parallel/children-config-with-slot" in your browser to investigate the error.
             - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
           Stopping prerender due to instant validation errors."
          `
            )
            expect(result.exitCode).toBe(1)
          }
        })

        test('catches unsuspended dynamic content in both slots when config is on fork-point layout', async ({
          browser,
        }) => {
          if (isNextDev) {
            await navigateTo(browser, '/suspense-in-root/parallel/fork-layout-config-with-slot')
            await expectInlineSnapshot(
              await getInstantInsight(browser),
              `
           [
             {
               "cause": [
                 {
                   "label": "Caused by: Instant Validation",
                   "source": "app/suspense-in-root/parallel/fork-layout-config-with-slot/layout.tsx (3:24) @ instant
           > 3 | export const instant = { level: 'experimental-error' }
               |                        ^",
                   "stack": [
                     "instant app/suspense-in-root/parallel/fork-layout-config-with-slot/layout.tsx (3:24)",
                     "Set.forEach <anonymous>",
                   ],
                 },
               ],
               "description": "Next.js encountered runtime data during a navigation.",
               "environmentLabel": "Server",
               "label": "Instant",
               "source": "app/suspense-in-root/parallel/fork-layout-config-with-slot/@slot/page.tsx (4:16) @ SlotPage
           > 4 |   await cookies()
               |                ^",
               "stack": [
                 "SlotPage app/suspense-in-root/parallel/fork-layout-config-with-slot/@slot/page.tsx (4:16)",
               ],
             },
             {
               "cause": [
                 {
                   "label": "Caused by: Instant Validation",
                   "source": "app/suspense-in-root/parallel/fork-layout-config-with-slot/layout.tsx (3:24) @ instant
           > 3 | export const instant = { level: 'experimental-error' }
               |                        ^",
                   "stack": [
                     "instant app/suspense-in-root/parallel/fork-layout-config-with-slot/layout.tsx (3:24)",
                     "Set.forEach <anonymous>",
                   ],
                 },
               ],
               "description": "Next.js encountered runtime data during a navigation.",
               "environmentLabel": "Server",
               "label": "Instant",
               "source": "app/suspense-in-root/parallel/fork-layout-config-with-slot/page.tsx (4:16) @ ChildrenPage
           > 4 |   await cookies()
               |                ^",
               "stack": [
                 "ChildrenPage app/suspense-in-root/parallel/fork-layout-config-with-slot/page.tsx (4:16)",
               ],
             },
           ]
          `
            )
          } else {
            const result = await prerender(
              '/suspense-in-root/parallel/fork-layout-config-with-slot'
            )
            await expectInlineSnapshot(
              extractBuildValidationError(result.cliOutput),
              `
           "Error: Route "/suspense-in-root/parallel/fork-layout-config-with-slot": Next.js encountered runtime data during prerendering or a navigation.

           \`cookies()\`, \`headers()\`, \`params\`, or \`searchParams\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

           Ways to fix this:
             - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
             - [block] Set \`export const instant = false\` to allow a blocking route

           Learn more: https://nextjs.org/docs/messages/blocking-prerender-runtime
               at div (<anonymous>)
               at body (<anonymous>)
               at html (<anonymous>)
               at a (<anonymous>)
           Error: Route "/suspense-in-root/parallel/fork-layout-config-with-slot": Next.js encountered runtime data during prerendering or a navigation.

           \`cookies()\`, \`headers()\`, \`params\`, or \`searchParams\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

           Ways to fix this:
             - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
             - [block] Set \`export const instant = false\` to allow a blocking route

           Learn more: https://nextjs.org/docs/messages/blocking-prerender-runtime
               at body (<anonymous>)
               at html (<anonymous>)
               at b (<anonymous>)
           Build-time instant validation failed for route "/suspense-in-root/parallel/fork-layout-config-with-slot".
           To get a more detailed stack trace and pinpoint the issue, try one of the following:
             - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/parallel/fork-layout-config-with-slot" in your browser to investigate the error.
             - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
           Stopping prerender due to instant validation errors."
          `
            )
            expect(result.exitCode).toBe(1)
          }
        })
      }

      function registerValidSlotCases() {
        test('valid - config on both children and slot pages', async ({ browser }) => {
          if (isNextDev) {
            await navigateTo(browser, '/suspense-in-root/parallel/both-configs')
            await expectNoDevValidationErrors(browser, await browser.url())
          } else {
            const result = await prerender('/suspense-in-root/parallel/both-configs')
            expectNoBuildValidationErrors(result)
          }
        })

        test('valid - config on slot, children dynamic content inside Suspense', async ({
          browser,
        }) => {
          if (isNextDev) {
            await navigateTo(browser, '/suspense-in-root/parallel/slot-config-children-suspended')
            await expectNoDevValidationErrors(browser, await browser.url())
          } else {
            const result = await prerender(
              '/suspense-in-root/parallel/slot-config-children-suspended'
            )
            expectNoBuildValidationErrors(result)
          }
        })
      }

      function registerConditionalSlotCases() {
        test('valid - both slots render, no cookies', async ({ browser }) => {
          const href = '/suspense-in-root/parallel/conditional-breadcrumbs/show-both/unblocked'
          if (isNextDev) {
            await navigateTo(browser, href)
            await expectNoDevValidationErrors(browser, await browser.url())
          } else {
            const result = await prerender(href)
            expectNoBuildValidationErrors(result)
          }
        })

        test('valid - only configured children slot renders, no cookies', async ({ browser }) => {
          const href =
            '/suspense-in-root/parallel/conditional-breadcrumbs/show-only-children/unblocked'
          if (isNextDev) {
            await navigateTo(browser, href)
            await expectNoDevValidationErrors(browser, await browser.url())
          } else {
            const result = await prerender(href)
            expectNoBuildValidationErrors(result)
          }
        })

        test('valid - only configured children slot renders, breadcrumbs blocked', async ({
          browser,
        }) => {
          const href =
            '/suspense-in-root/parallel/conditional-breadcrumbs/show-only-children/blocked'
          if (isNextDev) {
            await navigateTo(browser, href)
            await expectNoDevValidationErrors(browser, await browser.url())
          } else {
            const result = await prerender(href)
            expectNoBuildValidationErrors(result)
          }
        })

        test('errors when both slots render and breadcrumbs calls cookies', async ({ browser }) => {
          const href = '/suspense-in-root/parallel/conditional-breadcrumbs/show-both/blocked'
          if (isNextDev) {
            await navigateTo(browser, href)
            await expectInlineSnapshot(
              await getInstantInsight(browser),
              `
           {
             "cause": [
               {
                 "label": "Caused by: Instant Validation",
                 "source": "app/suspense-in-root/parallel/conditional-breadcrumbs/show-both/blocked/page.tsx (1:24) @ instant
           > 1 | export const instant = { level: 'experimental-error' }
               |                        ^",
                 "stack": [
                   "instant app/suspense-in-root/parallel/conditional-breadcrumbs/show-both/blocked/page.tsx (1:24)",
                   "Set.forEach <anonymous>",
                 ],
               },
             ],
             "description": "Next.js encountered runtime data during a navigation.",
             "environmentLabel": "Server",
             "label": "Instant",
             "source": "app/suspense-in-root/parallel/conditional-breadcrumbs/show-both/@breadcrumbs/blocked/page.tsx (3:16) @ BreadcrumbsPage
           > 3 |   await cookies()
               |                ^",
             "stack": [
               "BreadcrumbsPage app/suspense-in-root/parallel/conditional-breadcrumbs/show-both/@breadcrumbs/blocked/page.tsx (3:16)",
             ],
           }
          `
            )
          } else {
            const result = await prerender(href)
            await expectInlineSnapshot(
              extractBuildValidationError(result.cliOutput),
              `
           "Error: Route "/suspense-in-root/parallel/conditional-breadcrumbs/show-both/blocked": Next.js encountered runtime data during prerendering or a navigation.

           \`cookies()\`, \`headers()\`, \`params\`, or \`searchParams\` accessed outside of \`<Suspense>\` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.

           Ways to fix this:
             - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
             - [block] Set \`export const instant = false\` to allow a blocking route

           Learn more: https://nextjs.org/docs/messages/blocking-prerender-runtime
               at div (<anonymous>)
               at main (<anonymous>)
               at body (<anonymous>)
               at html (<anonymous>)
               at a (<anonymous>)
           Build-time instant validation failed for route "/suspense-in-root/parallel/conditional-breadcrumbs/show-both/blocked".
           To get a more detailed stack trace and pinpoint the issue, try one of the following:
             - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/parallel/conditional-breadcrumbs/show-both/blocked" in your browser to investigate the error.
             - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
           Stopping prerender due to instant validation errors."
          `
            )
            expect(result.exitCode).toBe(1)
          }
        })

        test('errors when configured children slot is hidden, no cookies', async ({ browser }) => {
          const href =
            '/suspense-in-root/parallel/conditional-breadcrumbs/show-only-breadcrumbs/unblocked'
          if (isNextDev) {
            await navigateTo(browser, href)
            await expectInlineSnapshot(
              await getInstantInsight(browser),
              `
           {
             "description": "Next.js could not validate that a segment in your UI has instant navigation.",
             "environmentLabel": "Server",
             "label": "Instant",
             "source": "/suspense-in-root/parallel/conditional-breadcrumbs/show-only-breadcrumbs/unblocked
           │
           │ ├─ suspense-in-root/
           │ │  ├─ parallel/
           │ │  │  ├─ conditional-breadcrumbs/
           │ │  │  │  ├─ show-only-breadcrumbs/
           │ │  │  │  │  ├─ (group)/
           │ │  │  │  │  │  ├─ unblocked/
           │                   └─ page.tsx ← not reached during validation
           │",
             "stack": [],
           }
          `
            )
          } else {
            // The route group workaround only fires in dev mode; build-time
            // pattern matching doesn't resolve through (group)/ so the
            // route is skipped entirely (no validation markers emitted).
            const result = await prerender(href)
            expectBuildValidationSkipped(result)
          }
        })

        test('errors when configured children slot is hidden, breadcrumbs blocked', async ({
          browser,
        }) => {
          const href =
            '/suspense-in-root/parallel/conditional-breadcrumbs/show-only-breadcrumbs/blocked'
          if (isNextDev) {
            await navigateTo(browser, href)
            await expectInlineSnapshot(
              await getInstantInsight(browser),
              `
           {
             "cause": [
               {
                 "label": "Caused by: Instant Validation",
                 "source": "app/suspense-in-root/parallel/conditional-breadcrumbs/show-only-breadcrumbs/(group)/blocked/page.tsx (1:24) @ instant
           > 1 | export const instant = { level: 'experimental-error' }
               |                        ^",
                 "stack": [
                   "instant app/suspense-in-root/parallel/conditional-breadcrumbs/show-only-breadcrumbs/(group)/blocked/page.tsx (1:24)",
                   "Set.forEach <anonymous>",
                 ],
               },
             ],
             "description": "Next.js encountered runtime data during a navigation.",
             "environmentLabel": "Server",
             "label": "Instant",
             "source": "app/suspense-in-root/parallel/conditional-breadcrumbs/show-only-breadcrumbs/@breadcrumbs/blocked/page.tsx (3:16) @ BreadcrumbsPage
           > 3 |   await cookies()
               |                ^",
             "stack": [
               "BreadcrumbsPage app/suspense-in-root/parallel/conditional-breadcrumbs/show-only-breadcrumbs/@breadcrumbs/blocked/page.tsx (3:16)",
             ],
           }
          `
            )
          } else {
            // The route group workaround only fires in dev mode; build-time
            // pattern matching doesn't resolve through (group)/ so the
            // route is skipped entirely (no validation markers emitted).
            const result = await prerender(href)
            expectBuildValidationSkipped(result)
          }
        })
      }
    })
  }
}
