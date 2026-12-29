import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import stripAnsi from 'strip-ansi'
import { createNextApp, isTurbopack, type NextAppOptions } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectCollapsedRedbox, expectRedbox, overlay } from '../../../../support/overlay.ts'

/** The body of cache-components-dev-errors.test.ts, for the variants that set `process.env` first. */
export function registerCacheComponentsDevErrors({
  source,
  hostEnv,
}: Pick<NextAppOptions, 'source' | 'hostEnv'>) {
  test.describe('Cache Components Dev Errors', () => {
    const next = createNextApp({
      source,
      hostEnv,
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should show a red box error on the SSR render', async ({ browser }) => {
      await openPage(browser, next, '/error')

      // TODO(veil): The "Page <anonymous>" frame should be omitted.
      // Interestingly, it only appears on initial load, and not when
      // soft-navigating to the page (see test below).
      await expectCollapsedRedbox(
        browser,
        `
     {
       "description": "Next.js encountered the unstable value Math.random() while prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/error/page.tsx (2:23) @ Page
     > 2 |   const random = Math.random()
         |                       ^",
       "stack": [
         "Page app/error/page.tsx (2:23)",
         "Page <anonymous>",
       ],
     }
    `
      )
    })

    test('should not show a red box error on client navigations', async ({ browser }) => {
      await openPage(browser, next, '/no-error')

      await expect.poll(() => overlay(browser).hasErrorToast(), { timeout: 3000 }).toBe(false)

      await browser.locator("[href='/error']").first().click()
      await overlay(browser).waitForNoErrorToast()

      await openPage(browser, next, '/error', { waitHydration: false })

      // TODO: React should not include the anon stack in the Owner Stack.
      await expectCollapsedRedbox(
        browser,
        `
     {
       "description": "Next.js encountered the unstable value Math.random() while prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/error/page.tsx (2:23) @ Page
     > 2 |   const random = Math.random()
         |                       ^",
       "stack": [
         "Page app/error/page.tsx (2:23)",
         "Page <anonymous>",
       ],
     }
    `
      )
    })

    test('should not log unhandled rejections for persistently thrown top-level errors', async ({
      browser,
    }) => {
      const cliOutputLength = (await next.get<string>('cliOutput')).length
      const res = await fetch(next.url + '/top-level-error')
      expect(res.status).toBe(500)

      await expect
        .poll(() => stripAnsi(next.cliOutput.slice(cliOutputLength)), { timeout: 3000 })
        .toContain('GET /top-level-error 500')

      expect((await next.get<string>('cliOutput')).slice(cliOutputLength)).not.toContain(
        'unhandledRejection'
      )
    })

    // NOTE: when update this snapshot, use `pnpm build` in packages/next to avoid next source code get mapped to source.
    test('should display error when component accessed data without suspense boundary', async ({
      browser,
    }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/no-accessed-data')

      await expect
        .poll(() => next.cliOutput.slice(outputIndex), { timeout: 3000 })
        .toContain('Error: Route "/no-accessed-data"')

      expect(stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))).toContain(
        'https://nextjs.org/docs/messages/blocking-prerender-dynamic'
      )
      expect(stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))).toContain(
        '\n    at Page (app/no-accessed-data/page.js:2:9)' +
          '\n  1 | export default async function Page() {' +
          '\n> 2 |   await new Promise((r) => setTimeout(r, 200))' +
          '\n    |         ^' +
          '\n  3 |   return <p>Page</p>' +
          '\n  4 | }'
      )

      await expectCollapsedRedbox(
        browser,
        `
     {
       "description": "Next.js encountered uncached data during prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/no-accessed-data/page.js (2:9) @ Page
     > 2 |   await new Promise((r) => setTimeout(r, 200))
         |         ^",
       "stack": [
         "Page app/no-accessed-data/page.js (2:9)",
       ],
     }
    `
      )
    })

    test('should clear segment errors after correcting them', async ({ browser }) => {
      await next.patchFile(
        'app/page.tsx',
        outdent`
      export const revalidate = 10
      export default function Page() {
        return (
          <div>Hello World</div>
        );
      }
    `,
        async () => {
          await openPage(browser, next, '/')
          if (isTurbopack) {
            await expectRedbox(
              browser,
              `
           {
             "description": "Route segment config "revalidate" is not compatible with \`nextConfig.cacheComponents\`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components",
             "environmentLabel": null,
             "label": "Build Error",
             "source": "./app/page.tsx (1:14)
           Error: Route segment config "revalidate" is not compatible with \`nextConfig.cacheComponents\`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components
           > 1 | export const revalidate = 10
               |              ^^^^^^^^^^",
             "stack": [],
           }
          `
            )
          } else if (process.env.NEXT_RSPACK) {
            await expectRedbox(
              browser,
              `
           {
             "description": "  ╰─▶   × Error:   x Route segment config "revalidate" is not compatible with \`nextConfig.cacheComponents\`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components",
             "environmentLabel": null,
             "label": "Build Error",
             "source": "./app/page.tsx
             ╰─▶   × Error:   x Route segment config "revalidate" is not compatible with \`nextConfig.cacheComponents\`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components
                   │    ,-[1:1]
                   │  1 | export const revalidate = 10
                   │    :              ^^^^^^^^^^
                   │  2 | export default function Page() {
                   │  3 |   return (
                   │  4 |     <div>Hello World</div>
                   │    \`----
                   │",
             "stack": [],
           }
          `
            )
          } else {
            await expectRedbox(
              browser,
              `
           {
             "description": "  x Route segment config "revalidate" is not compatible with \`nextConfig.cacheComponents\`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components",
             "environmentLabel": null,
             "label": "Build Error",
             "source": "./app/page.tsx
           Error:   x Route segment config "revalidate" is not compatible with \`nextConfig.cacheComponents\`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components
              ,-[1:1]
            1 | export const revalidate = 10
              :              ^^^^^^^^^^
            2 | export default function Page() {
            3 |   return (
            4 |     <div>Hello World</div>
              \`----",
             "stack": [],
           }
          `
            )
          }
        }
      )

      await overlay(browser).waitForNoRedbox()
    })
  })
}
