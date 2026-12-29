import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, type NextAppOptions } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  expectInlineSnapshot,
  loadRepoHelper,
  overlayBrowser,
} from '../../../../support/overlay.ts'

const { createGetInstantInsight } = await loadRepoHelper<
  typeof import('../../../../../test/lib/e2e-utils/instant-validation.ts')
>('test/lib/e2e-utils/instant-validation.ts')

/** The body of instant-validation-causes.test.ts, for the variants that set `process.env` first. */
export function registerInstantValidationCauses({
  source,
  hostEnv,
}: Pick<NextAppOptions, 'source' | 'hostEnv'>) {
  test.describe('instant validation causes', () => {
    const next = createNextApp({
      source,
      hostEnv,
      setup: {
        env: {
          NEXT_TEST_LOG_VALIDATION: '1',
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    let currentCliOutputIndex = 0
    test.beforeEach(async () => {
      currentCliOutputIndex = (await next.get<string>('cliOutput')).length
    })

    function getCliOutputSinceMark(): string {
      if (next.cliOutput.length < currentCliOutputIndex) {
        currentCliOutputIndex = 0
      }
      return next.cliOutput.slice(currentCliOutputIndex)
    }

    const getInstantInsight = createGetInstantInsight(
      getCliOutputSinceMark,
      next as unknown as Parameters<typeof createGetInstantInsight>[1]
    )

    test('named export - export { instant }', async ({ browser }) => {
      await openPage(browser, next, '/named-export')
      await expectInlineSnapshot(
        await getInstantInsight(overlayBrowser(browser)),
        `
     {
       "cause": [
         {
           "label": "Caused by: Instant Validation",
           "source": "app/named-export/page.tsx (3:17) @ instant
     > 3 | const instant = true
         |                 ^",
           "stack": [
             "instant app/named-export/page.tsx (3:17)",
             "Set.forEach <anonymous>",
           ],
         },
       ],
       "description": "Next.js encountered uncached data during a navigation.",
       "environmentLabel": "Server",
       "label": "Instant",
       "source": "app/named-export/page.tsx (7:19) @ Page
     >  7 |   await connection()
          |                   ^",
       "stack": [
         "Page app/named-export/page.tsx (7:19)",
       ],
     }
    `
      )
    })

    test('aliased export - export { instantConfig as instant }', async ({ browser }) => {
      await openPage(browser, next, '/aliased-export')
      await expectInlineSnapshot(
        await getInstantInsight(overlayBrowser(browser)),
        `
     {
       "cause": [
         {
           "label": "Caused by: Instant Validation",
           "source": "app/aliased-export/page.tsx (3:23) @ instant
     > 3 | const instantConfig = true
         |                       ^",
           "stack": [
             "instant app/aliased-export/page.tsx (3:23)",
             "Set.forEach <anonymous>",
           ],
         },
       ],
       "description": "Next.js encountered uncached data during a navigation.",
       "environmentLabel": "Server",
       "label": "Instant",
       "source": "app/aliased-export/page.tsx (7:19) @ Page
     >  7 |   await connection()
          |                   ^",
       "stack": [
         "Page app/aliased-export/page.tsx (7:19)",
       ],
     }
    `
      )
    })

    test('re-export - export { instant } from "./config"', async ({ browser }) => {
      await openPage(browser, next, '/reexport')
      await expectInlineSnapshot(
        await getInstantInsight(overlayBrowser(browser)),
        `
     {
       "cause": [
         {
           "label": "Caused by: Instant Validation",
           "source": "app/reexport/page.tsx (3:10) @ instant
     > 3 | export { instant } from './config'
         |          ^",
           "stack": [
             "instant app/reexport/page.tsx (3:10)",
             "Set.forEach <anonymous>",
           ],
         },
       ],
       "description": "Next.js encountered uncached data during a navigation.",
       "environmentLabel": "Server",
       "label": "Instant",
       "source": "app/reexport/page.tsx (6:19) @ Page
     > 6 |   await connection()
         |                   ^",
       "stack": [
         "Page app/reexport/page.tsx (6:19)",
       ],
     }
    `
      )
    })

    test('indirect export - const instantConfig = _instant; export { instantConfig as instant }', async ({
      browser,
    }) => {
      await openPage(browser, next, '/indirect-export')
      // Ideally we'd be pointing at the original value declaration.
      // We're not following declarations recursively mostly to keep the implementation simpler
      // presuming that almost all configs are just `export const instant = ...`
      await expectInlineSnapshot(
        await getInstantInsight(overlayBrowser(browser)),
        `
     {
       "cause": [
         {
           "label": "Caused by: Instant Validation",
           "source": "app/indirect-export/page.tsx (4:23) @ instant
     > 4 | const instantConfig = _instant
         |                       ^",
           "stack": [
             "instant app/indirect-export/page.tsx (4:23)",
             "Set.forEach <anonymous>",
           ],
         },
       ],
       "description": "Next.js encountered uncached data during a navigation.",
       "environmentLabel": "Server",
       "label": "Instant",
       "source": "app/indirect-export/page.tsx (8:19) @ Page
     >  8 |   await connection()
          |                   ^",
       "stack": [
         "Page app/indirect-export/page.tsx (8:19)",
       ],
     }
    `
      )
    })

    test('does not add an instant stack for random instant exports', async ({ browser }) => {
      await openPage(browser, next, '/not-actual-instant')
      const config = browser.locator('[data-testid="config"]').first()
      await config.waitFor({ timeout: 10_000 })
      expect(await config.textContent()).toBe(JSON.stringify({ instant: false }))
    })
  })
}
