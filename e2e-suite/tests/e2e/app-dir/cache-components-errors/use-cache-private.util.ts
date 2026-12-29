// Ported from test/e2e/app-dir/cache-components-errors/use-cache-private.util.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import {
  expectCollapsedRedbox,
  expectInlineSnapshot,
  expectRedbox,
} from '../../../../support/overlay.ts'
import { readText } from '../../element-reads.util.ts'
import type { CacheComponentsErrorsContext } from './shared.util.ts'
import { getPrerenderOutput } from './utils.util.ts'

export function registerUseCachePrivateTests(ctx: CacheComponentsErrorsContext) {
  const { next, isTurbopack, isDebugPrerender, prerender } = ctx

  let cliOutputLength: number
  test.beforeEach(async () => {
    cliOutputLength = (await next.get<string>('cliOutput')).length
  })

  test.describe('With `use cache: private`', () => {
    test.describe('in `unstable_cache`', () => {
      if (isNextDev) {
        test('should show a redbox error', async ({ browser }) => {
          await openPage(browser, next, '/use-cache-private-in-unstable-cache')

          if (isTurbopack) {
            await expectRedbox(
              browser,
              `
             {
               "description": "Route "/use-cache-private-in-unstable-cache": \`"use cache: private"\` can't be used inside \`unstable_cache()\` because \`unstable_cache()\` uses a shared cache that can't contain private request data. Call the private cached function outside \`unstable_cache()\`.
             Learn more: https://nextjs.org/docs/messages/use-cache-private-composition",
               "environmentLabel": "Server",
               "label": "Runtime Error",
               "source": "app/use-cache-private-in-unstable-cache/page.tsx (21:38) @ <anonymous>
             > 21 | const getCachedData = unstable_cache(async () => {
                  |                                      ^",
               "stack": [
                 "<anonymous> app/use-cache-private-in-unstable-cache/page.tsx (21:38)",
                 "ComponentWithCachedData app/use-cache-private-in-unstable-cache/page.tsx (16:16)",
               ],
             }
            `
            )
          } else {
            await expectRedbox(
              browser,
              `
             {
               "description": "Route "/use-cache-private-in-unstable-cache": \`"use cache: private"\` can't be used inside \`unstable_cache()\` because \`unstable_cache()\` uses a shared cache that can't contain private request data. Call the private cached function outside \`unstable_cache()\`.
             Learn more: https://nextjs.org/docs/messages/use-cache-private-composition",
               "environmentLabel": "Server",
               "label": "Runtime Error",
               "source": "app/use-cache-private-in-unstable-cache/page.tsx (21:38) @ eval
             > 21 | const getCachedData = unstable_cache(async () => {
                  |                                      ^",
               "stack": [
                 "eval app/use-cache-private-in-unstable-cache/page.tsx (21:38)",
                 "ComponentWithCachedData app/use-cache-private-in-unstable-cache/page.tsx (16:16)",
               ],
             }
            `
            )
          }
        })
      } else {
        test('should error the build', async () => {
          try {
            await prerender('/use-cache-private-in-unstable-cache')
          } catch {
            // we expect the build to fail
          }

          const output = getPrerenderOutput(
            (await next.get<string>('cliOutput')).slice(cliOutputLength),
            { isMinified: !isDebugPrerender }
          )

          if (isDebugPrerender) {
            if (isTurbopack) {
              await expectInlineSnapshot(
                output,
                `
                 "Error: Route "/use-cache-private-in-unstable-cache": \`"use cache: private"\` can't be used inside \`unstable_cache()\` because \`unstable_cache()\` uses a shared cache that can't contain private request data. Call the private cached function outside \`unstable_cache()\`.
                 Learn more: https://nextjs.org/docs/messages/use-cache-private-composition
                     at <unknown> (app/use-cache-private-in-unstable-cache/page.tsx:21:38)
                     at async ComponentWithCachedData (app/use-cache-private-in-unstable-cache/page.tsx:16:16)
                   19 | }
                   20 |
                 > 21 | const getCachedData = unstable_cache(async () => {
                      |                                      ^
                   22 |   'use cache: private'
                   23 |
                   24 |   return fetch('https://next-data-api-endpoint.vercel.app/api/random').then(
                 To debug the issue, start the app in development mode by running \`next dev\`, then open "/use-cache-private-in-unstable-cache" in your browser to investigate the error.
                 Error occurred prerendering page "/use-cache-private-in-unstable-cache". Read more: https://nextjs.org/docs/messages/prerender-error

                 > Export encountered errors on 1 path:
                 	/use-cache-private-in-unstable-cache/page: /use-cache-private-in-unstable-cache"
                `
              )
            } else {
              await expectInlineSnapshot(
                output,
                `
               "Error: Route "/use-cache-private-in-unstable-cache": \`"use cache: private"\` can't be used inside \`unstable_cache()\` because \`unstable_cache()\` uses a shared cache that can't contain private request data. Call the private cached function outside \`unstable_cache()\`.
               Learn more: https://nextjs.org/docs/messages/use-cache-private-composition
                   at <unknown> (webpack:///app/use-cache-private-in-unstable-cache/page.tsx:21:38)
                   at async ComponentWithCachedData (webpack:///app/use-cache-private-in-unstable-cache/page.tsx:16:16)
                 19 | }
                 20 |
               > 21 | const getCachedData = unstable_cache(async () => {
                    |                                      ^
                 22 |   'use cache: private'
                 23 |
                 24 |   return fetch('https://next-data-api-endpoint.vercel.app/api/random').then(
               To debug the issue, start the app in development mode by running \`next dev\`, then open "/use-cache-private-in-unstable-cache" in your browser to investigate the error.
               Error occurred prerendering page "/use-cache-private-in-unstable-cache". Read more: https://nextjs.org/docs/messages/prerender-error

               > Export encountered errors on 1 path:
               	/use-cache-private-in-unstable-cache/page: /use-cache-private-in-unstable-cache"
              `
              )
            }
          } else {
            if (isTurbopack) {
              await expectInlineSnapshot(
                output,
                `
                 "Error: Route "/use-cache-private-in-unstable-cache": \`"use cache: private"\` can't be used inside \`unstable_cache()\` because \`unstable_cache()\` uses a shared cache that can't contain private request data. Call the private cached function outside \`unstable_cache()\`.
                 Learn more: https://nextjs.org/docs/messages/use-cache-private-composition
                     at <unknown> (app/use-cache-private-in-unstable-cache/page.tsx:21:38)
                     at async g (app/use-cache-private-in-unstable-cache/page.tsx:16:16)
                   19 | }
                   20 |
                 > 21 | const getCachedData = unstable_cache(async () => {
                      |                                      ^
                   22 |   'use cache: private'
                   23 |
                   24 |   return fetch('https://next-data-api-endpoint.vercel.app/api/random').then(
                 To get a more detailed stack trace and pinpoint the issue, try one of the following:
                   - Start the app in development mode by running \`next dev\`, then open "/use-cache-private-in-unstable-cache" in your browser to investigate the error.
                   - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
                 Error occurred prerendering page "/use-cache-private-in-unstable-cache". Read more: https://nextjs.org/docs/messages/prerender-error
                 Export encountered an error on /use-cache-private-in-unstable-cache/page: /use-cache-private-in-unstable-cache, exiting the build."
                `
              )
            } else {
              await expectInlineSnapshot(
                output,
                `
               "Error: Route "/use-cache-private-in-unstable-cache": \`"use cache: private"\` can't be used inside \`unstable_cache()\` because \`unstable_cache()\` uses a shared cache that can't contain private request data. Call the private cached function outside \`unstable_cache()\`.
               Learn more: https://nextjs.org/docs/messages/use-cache-private-composition
                   at a (<next-dist-dir>)
                   at b (<next-dist-dir>)
                   at c (<next-dist-dir>)
               To get a more detailed stack trace and pinpoint the issue, try one of the following:
                 - Start the app in development mode by running \`next dev\`, then open "/use-cache-private-in-unstable-cache" in your browser to investigate the error.
                 - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
               Error occurred prerendering page "/use-cache-private-in-unstable-cache". Read more: https://nextjs.org/docs/messages/prerender-error
               Export encountered an error on /use-cache-private-in-unstable-cache/page: /use-cache-private-in-unstable-cache, exiting the build."
              `
              )
            }
          }
        })
      }
    })

    test.describe('in `use cache`', () => {
      if (isNextDev) {
        test('should show a redbox error', async ({ browser }) => {
          await openPage(browser, next, '/use-cache-private-in-use-cache')

          await expectRedbox(
            browser,
            `
           {
             "description": "Route "/use-cache-private-in-use-cache": \`"use cache: private"\` can't be nested inside \`"use cache"\` because a shared cached function can't depend on private request data. Nest it only inside another \`"use cache: private"\`.
           Learn more: https://nextjs.org/docs/messages/use-cache-private-composition",
             "environmentLabel": "Cache",
             "label": "Runtime Error",
             "source": "app/use-cache-private-in-use-cache/page.tsx (15:1) @ Private
           > 15 | async function Private() {
                | ^",
             "stack": [
               "Private app/use-cache-private-in-use-cache/page.tsx (15:1)",
             ],
           }
          `
          )
        })
      } else {
        test('should error the build', async () => {
          try {
            await prerender('/use-cache-private-in-use-cache')
          } catch {
            // we expect the build to fail
          }

          const output = getPrerenderOutput(
            (await next.get<string>('cliOutput')).slice(cliOutputLength),
            { isMinified: !isDebugPrerender }
          )

          // TODO: Ideally, the error should only be shown once.
          if (isDebugPrerender) {
            if (isTurbopack) {
              await expectInlineSnapshot(
                output,
                `
                 "Error: Route "/use-cache-private-in-use-cache": \`"use cache: private"\` can't be nested inside \`"use cache"\` because a shared cached function can't depend on private request data. Nest it only inside another \`"use cache: private"\`.
                 Learn more: https://nextjs.org/docs/messages/use-cache-private-composition
                     at Private (app/use-cache-private-in-use-cache/page.tsx:15:1)
                   13 | }
                   14 |
                 > 15 | async function Private() {
                      | ^
                   16 |   'use cache: private'
                   17 |
                   18 |   return <p>Private</p> {
                   digest: '<error-digest>'
                 }
                 To debug the issue, start the app in development mode by running \`next dev\`, then open "/use-cache-private-in-use-cache" in your browser to investigate the error.
                 Error occurred prerendering page "/use-cache-private-in-use-cache". Read more: https://nextjs.org/docs/messages/prerender-error

                 > Export encountered errors on 1 path:
                 	/use-cache-private-in-use-cache/page: /use-cache-private-in-use-cache"
                `
              )
            } else
              await expectInlineSnapshot(
                output,
                `
               "Error: Route "/use-cache-private-in-use-cache": \`"use cache: private"\` can't be nested inside \`"use cache"\` because a shared cached function can't depend on private request data. Nest it only inside another \`"use cache: private"\`.
               Learn more: https://nextjs.org/docs/messages/use-cache-private-composition
                   at Private (webpack:///app/use-cache-private-in-use-cache/page.tsx:15:1)
                 13 | }
                 14 |
               > 15 | async function Private() {
                    | ^
                 16 |   'use cache: private'
                 17 |
                 18 |   return <p>Private</p> {
                 digest: '<error-digest>'
               }
               To debug the issue, start the app in development mode by running \`next dev\`, then open "/use-cache-private-in-use-cache" in your browser to investigate the error.
               Error occurred prerendering page "/use-cache-private-in-use-cache". Read more: https://nextjs.org/docs/messages/prerender-error

               > Export encountered errors on 1 path:
               \t/use-cache-private-in-use-cache/page: /use-cache-private-in-use-cache"
              `
              )
          } else {
            if (isTurbopack) {
              await expectInlineSnapshot(
                output,
                `
                 "⨯ Error: Route "/use-cache-private-in-use-cache": \`"use cache: private"\` can't be nested inside \`"use cache"\` because a shared cached function can't depend on private request data. Nest it only inside another \`"use cache: private"\`.
                 Learn more: https://nextjs.org/docs/messages/use-cache-private-composition
                     at <unknown> (app/use-cache-private-in-use-cache/page.tsx:15:1)
                   13 | }
                   14 |
                 > 15 | async function Private() {
                      | ^
                   16 |   'use cache: private'
                   17 |
                   18 |   return <p>Private</p> {
                   digest: '<error-digest>'
                 }
                 Error: Route "/use-cache-private-in-use-cache": \`"use cache: private"\` can't be nested inside \`"use cache"\` because a shared cached function can't depend on private request data. Nest it only inside another \`"use cache: private"\`.
                 Learn more: https://nextjs.org/docs/messages/use-cache-private-composition
                     at <unknown> (app/use-cache-private-in-use-cache/page.tsx:15:1)
                   13 | }
                   14 |
                 > 15 | async function Private() {
                      | ^
                   16 |   'use cache: private'
                   17 |
                   18 |   return <p>Private</p> {
                   digest: '<error-digest>'
                 }
                 To get a more detailed stack trace and pinpoint the issue, try one of the following:
                   - Start the app in development mode by running \`next dev\`, then open "/use-cache-private-in-use-cache" in your browser to investigate the error.
                   - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
                 Error occurred prerendering page "/use-cache-private-in-use-cache". Read more: https://nextjs.org/docs/messages/prerender-error
                 Export encountered an error on /use-cache-private-in-use-cache/page: /use-cache-private-in-use-cache, exiting the build."
                `
              )
            } else {
              await expectInlineSnapshot(
                output,
                `
               "⨯ Error: Route "/use-cache-private-in-use-cache": \`"use cache: private"\` can't be nested inside \`"use cache"\` because a shared cached function can't depend on private request data. Nest it only inside another \`"use cache: private"\`.
               Learn more: https://nextjs.org/docs/messages/use-cache-private-composition
                   at a (<next-dist-dir>) {
                 digest: '<error-digest>'
               }
               Error: Route "/use-cache-private-in-use-cache": \`"use cache: private"\` can't be nested inside \`"use cache"\` because a shared cached function can't depend on private request data. Nest it only inside another \`"use cache: private"\`.
               Learn more: https://nextjs.org/docs/messages/use-cache-private-composition
                   at b (<next-dist-dir>) {
                 digest: '<error-digest>'
               }
               To get a more detailed stack trace and pinpoint the issue, try one of the following:
                 - Start the app in development mode by running \`next dev\`, then open "/use-cache-private-in-use-cache" in your browser to investigate the error.
                 - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
               Error occurred prerendering page "/use-cache-private-in-use-cache". Read more: https://nextjs.org/docs/messages/prerender-error
               Export encountered an error on /use-cache-private-in-use-cache/page: /use-cache-private-in-use-cache, exiting the build."
              `
              )
            }
          }
        })
      }
    })

    test.describe('without Suspense', () => {
      if (isNextDev) {
        test('should show a redbox error', async ({ browser }) => {
          await openPage(browser, next, '/use-cache-private-without-suspense')

          await expectCollapsedRedbox(
            browser,
            `
           {
             "description": "Next.js encountered runtime data during prerendering.",
             "environmentLabel": "Server",
             "label": "Blocking Route",
             "source": "app/use-cache-private-without-suspense/page.tsx (15:1) @ Private
           > 15 | async function Private() {
                | ^",
             "stack": [
               "Private app/use-cache-private-without-suspense/page.tsx (15:1)",
               "Page app/use-cache-private-without-suspense/page.tsx (10:7)",
             ],
           }
          `
          )
        })
      } else {
        test('should error the build', async () => {
          try {
            await prerender('/use-cache-private-without-suspense')
          } catch {
            // we expect the build to fail
          }

          const output = getPrerenderOutput(
            (await next.get<string>('cliOutput')).slice(cliOutputLength),
            { isMinified: !isDebugPrerender }
          )

          if (isTurbopack) {
            if (isDebugPrerender) {
              await expectInlineSnapshot(
                output,
                `
               "Error: Route "/use-cache-private-without-suspense": Next.js encountered uncached or runtime data during prerendering.

               \`fetch(...)\`, \`cookies()\`, \`headers()\`, \`params\`, \`searchParams\`, or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

               Ways to fix this:
                 - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
                 - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
                 - [block] Set \`export const instant = false\` to allow a blocking route

               Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
                   at Private (app/use-cache-private-without-suspense/page.tsx:15:1)
                   at Page (app/use-cache-private-without-suspense/page.tsx:10:7)
                 13 | }
                 14 |
               > 15 | async function Private() {
                    | ^
                 16 |   'use cache: private'
                 17 |
                 18 |   return <p>Private</p>
               To debug the issue, start the app in development mode by running \`next dev\`, then open "/use-cache-private-without-suspense" in your browser to investigate the error.
               Error occurred prerendering page "/use-cache-private-without-suspense". Read more: https://nextjs.org/docs/messages/prerender-error

               > Export encountered errors on 1 path:
               	/use-cache-private-without-suspense/page: /use-cache-private-without-suspense"
              `
              )
            } else {
              await expectInlineSnapshot(
                output,
                `
               "Error: Route "/use-cache-private-without-suspense": Next.js encountered uncached or runtime data during prerendering.

               \`fetch(...)\`, \`cookies()\`, \`headers()\`, \`params\`, \`searchParams\`, or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

               Ways to fix this:
                 - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
                 - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
                 - [block] Set \`export const instant = false\` to allow a blocking route

               Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
                   at main (<anonymous>)
                   at body (<anonymous>)
                   at html (<anonymous>)
               To get a more detailed stack trace and pinpoint the issue, try one of the following:
                 - Start the app in development mode by running \`next dev\`, then open "/use-cache-private-without-suspense" in your browser to investigate the error.
                 - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
               Error occurred prerendering page "/use-cache-private-without-suspense". Read more: https://nextjs.org/docs/messages/prerender-error
               Export encountered an error on /use-cache-private-without-suspense/page: /use-cache-private-without-suspense, exiting the build."
              `
              )
            }
          } else {
            if (isDebugPrerender) {
              // Webpack does not ignore the stack frame that points into
              // Next.js internals, and is also flaky on resolving the exact
              // location, so we don't assert on the stack frames here.
              expect(output).toContain(
                `Error: Route "/use-cache-private-without-suspense": Next.js encountered uncached or runtime data during prerendering.

\`fetch(...)\`, \`cookies()\`, \`headers()\`, \`params\`, \`searchParams\`, or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

Ways to fix this:
  - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
  - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
  - [block] Set \`export const instant = false\` to allow a blocking route

Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic`
              )
            } else {
              await expectInlineSnapshot(
                output,
                `
               "Error: Route "/use-cache-private-without-suspense": Next.js encountered uncached or runtime data during prerendering.

               \`fetch(...)\`, \`cookies()\`, \`headers()\`, \`params\`, \`searchParams\`, or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

               Ways to fix this:
                 - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
                 - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
                 - [block] Set \`export const instant = false\` to allow a blocking route

               Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
                   at a (<next-dist-dir>)
                   at b (<next-dist-dir>)
                   at c (<next-dist-dir>)
                   at d (<next-dist-dir>)
                   at e (<next-dist-dir>)
                   at f (<next-dist-dir>)
                   at g (<next-dist-dir>)
                   at h (<next-dist-dir>)
                   at i (<next-dist-dir>)
                   at j (<next-dist-dir>)
                   at main (<anonymous>)
                   at body (<anonymous>)
                   at html (<anonymous>)
                   at k (<next-dist-dir>)
                   at l (<next-dist-dir>)
                   at m (<next-dist-dir>)
                   at n (<next-dist-dir>)
                   at o (<next-dist-dir>)
                   at p (<next-dist-dir>)
                   at q (<next-dist-dir>)
                   at r (<next-dist-dir>)
                   at s (<next-dist-dir>)
                   at t (<next-dist-dir>)
                   at u (<next-dist-dir>)
               To get a more detailed stack trace and pinpoint the issue, try one of the following:
                 - Start the app in development mode by running \`next dev\`, then open "/use-cache-private-without-suspense" in your browser to investigate the error.
                 - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
               Error occurred prerendering page "/use-cache-private-without-suspense". Read more: https://nextjs.org/docs/messages/prerender-error
               Export encountered an error on /use-cache-private-without-suspense/page: /use-cache-private-without-suspense, exiting the build."
              `
              )
            }
          }
        })
      }
    })

    test.describe('with `connection()`', () => {
      if (isNextDev) {
        // TODO(restart-on-cache-miss): This error is written to `workStore.invalidDynamicUsageError`.
        // There's currently a race on whether these show up as
        // - a runtime error (thrown from `renderToHTMLOrFlightImpl`, after the RSC render)
        // - a console error (from inside `spawnDynamicValidationInDev`)
        // - nothing (if the error happens after SSR starts and after the prospective validation render finishes)
        // Ideally, these would always be a runtime error, but some recent timing changes break it.
        test.skip('should show a redbox error', async ({ browser }) => {
          await openPage(browser, next, '/use-cache-private-connection')

          await expectCollapsedRedbox(
            browser,
            `
               {
                 "description": "Route "/use-cache-private-connection": \`connection()\` can't be called inside \`"use cache: private"\` because private cached functions may run during prefetching, without a navigation request. Call it outside the cached function.
               Learn more: https://nextjs.org/docs/app/api-reference/directives/use-cache-private",
                 "environmentLabel": null,
                 "label": "Runtime Error",
                 "source": "app/use-cache-private-connection/page.tsx (25:21) @ Private
               > 25 |     await connection()
                    |                     ^",
                 "stack": [
                   "Private app/use-cache-private-connection/page.tsx (25:21)",
                 ],
               }
              `
          )
        })
      } else {
        // TODO: With prefetch sentinels this should yield a build error.
        test('should not fail the build and show no runtime error (caught in userland)', async ({
          browser,
        }) => {
          await prerender('/use-cache-private-connection')
          await next.call('start', { skipBuild: true })

          await openPage(browser, next, '/use-cache-private-connection', {
            pushErrorAsConsoleLog: true,
          })

          expect(await readText(browser, '#private')).toBe('Private')

          expect(await browserLogs(browser)).not.toContain(
            expect.objectContaining({ source: 'error' })
          )

          expect((await next.get<string>('cliOutput')).slice(cliOutputLength)).not.toContain(
            'Error'
          )
        })
      }
    })
  })
}
