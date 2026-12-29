// Ported from test/development/acceptance/ReactRefreshLogBox-stack-traces.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { createSandbox, expectRedbox, overlay } from '../../../support/overlay.ts'

const isReact18 = parseInt(process.env.NEXT_TEST_REACT_VERSION || '', 10) === 18

async function toggleCollapseCallStackFrames(browser: Browser) {
  const attribute = 'data-nextjs-call-stack-ignored-list-toggle-button'
  const button = browser.locator(`[${attribute}]`).first()
  await button.waitFor({ timeout: 5_000 })
  const lastExpanded = await button.getAttribute(attribute)
  await button.click()

  await expect.poll(() => button.getAttribute(attribute), { timeout: 3_000 }).not.toBe(lastExpanded)
}

test.describe('ReactRefreshLogBox', () => {
  const next = createNextApp({
    source: 'test/development/acceptance/ReactRefreshLogBox-stack-traces.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('Call stack count is correct for pages error', async ({ browser }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'pages/index.js',
          outdent`
            export default function Page() {
              if (typeof window !== 'undefined') {
                throw new Error('Client error')
              }
              return null
            }
          `,
        ],
      ])
    )

    if (isReact18) {
      // Wait for the error to reach the correct count
      await expect
        .poll(() => overlay(browser).getRedboxTotalErrorCount(), { timeout: 3_000 })
        .toBe(3)
      await expectRedbox(
        browser,
        `
       [
         {
           "description": "Client error",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "pages/index.js (3:11) @ Page
       > 3 |     throw new Error('Client error')
           |           ^",
           "stack": [
             "Page pages/index.js (3:11)",
           ],
         },
         {
           "description": "Client error",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "pages/index.js (3:11) @ Page
       > 3 |     throw new Error('Client error')
           |           ^",
           "stack": [
             "Page pages/index.js (3:11)",
           ],
         },
         {
           "description": "There was an error while hydrating. Because the error happened outside of a Suspense boundary, the entire root will switch to client rendering.",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": null,
           "stack": [],
         },
       ]
      `
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "description": "Client error",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "pages/index.js (3:11) @ Page
       > 3 |     throw new Error('Client error')
           |           ^",
         "stack": [
           "Page pages/index.js (3:11)",
         ],
       }
      `
      )
    }

    await toggleCollapseCallStackFrames(browser)

    // Expect more than the default amount of frames
    // The default stackTraceLimit results in max 9 [data-nextjs-call-stack-frame] elements

    const callStackFrames = await browser.locator('[data-nextjs-call-stack-frame]').count()

    expect(callStackFrames).toBeGreaterThan(9)
  })

  // TODO: hide the anonymous frames between 2 ignored frames
  test('should show anonymous frames from stack trace', async ({ browser }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'pages/index.js',
          outdent`
          export default function Page() {
            [1, 2, 3].map(() => {
              throw new Error("anonymous error!");
            })
          }`,
        ],
      ])
    )
    if (isTurbopack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "anonymous error!",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "pages/index.js (3:11) @ <unknown>
       > 3 |     throw new Error("anonymous error!");
           |           ^",
         "stack": [
           "<unknown> pages/index.js (3:11)",
           "Array.map <anonymous>",
           "Page pages/index.js (2:13)",
         ],
       }
      `
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "description": "anonymous error!",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "pages/index.js (3:11) @ eval
       > 3 |     throw new Error("anonymous error!");
           |           ^",
         "stack": [
           "eval pages/index.js (3:11)",
           "Array.map <anonymous>",
           "Page pages/index.js (2:13)",
         ],
       }
      `
      )
    }
  })

  test('should collapse nodejs internal stack frames from stack trace by default', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'pages/index.js',
          outdent`
          export default function Page() {}

          function createURL() {
            new URL("/", "invalid")
          }

          export function getServerSideProps() {
            createURL()
            return { props: {} }
          }`,
        ],
      ])
    )

    await expectRedbox(
      browser,
      `
     {
       "description": "Invalid URL",
       "environmentLabel": null,
       "label": "Runtime TypeError",
       "source": "pages/index.js (4:3) @ createURL
     > 4 |   new URL("/", "invalid")
         |   ^",
       "stack": [
         "createURL pages/index.js (4:3)",
         "getServerSideProps pages/index.js (8:3)",
       ],
     }
    `
    )

    await toggleCollapseCallStackFrames(browser)
    const stackExpanded = await overlay(browser).getRedboxCallStack()
    expect(stackExpanded).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          // ignore exact location.
          // If this breaks, choose a different error that contains Node.js internals in its stack.
          'new URL node:internal/url ('
        ),
      ])
    )
  })
})
