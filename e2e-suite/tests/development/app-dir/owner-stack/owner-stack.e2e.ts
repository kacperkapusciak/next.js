// Ported from test/development/app-dir/owner-stack/owner-stack.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import {
  expectCollapsedRedbox,
  expectInlineSnapshot,
  expectRedbox,
  overlay,
} from '../../../../support/overlay.ts'

// These stacks are not sourcemapped and therefore not ignore-listed.
// Feel free to update internal frames in assertions.
function normalizeBrowserConsoleStackTrace(trace: unknown) {
  if (typeof trace !== 'string') {
    return trace
  }
  return (
    trace
      // Removes React's internals i.e. incomplete ignore-listing
      .split(/at (react-stack-bottom-frame|Object\.react_stack_bottom_frame).*/m)[0]
      // Remove the location `()` part in every line of stack trace;
      .replace(/\(.*\)/g, '')
      // Remove the leading spaces in every line of stack trace;
      .replace(/^\s+/gm, '')
      .trim()
  )
}

test.describe('app-dir - owner-stack', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/owner-stack/owner-stack.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should log stitched error for browser uncaught errors', async ({ browser }) => {
    let errorStack: string | undefined
    await openPage(browser, next, '/browser/uncaught', {
      recordLogs: true,
      beforePageLoad(page) {
        page.on('pageerror', (error) => {
          errorStack = error.stack
        })
      },
    })

    if (!isTurbopack) {
      // Wait for Redbox to settle.
      // TODO: Don't reload when landing on a faulty page.
      // The issue may be that we receive an HMR update at all on landing.
      // This is flaky. Sometimes we miss that the reload happened.
      await expect
        .poll(() => browserLogs(browser), { timeout: 1000, intervals: [200] })
        .toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              message:
                '[Fast Refresh] performing full reload because your application had an unrecoverable error',
            }),
          ])
        )
        .catch(() => {})
    }

    await expectRedbox(
      browser,
      `
     {
       "description": "browser error",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": "app/browser/uncaught/page.js (5:11) @ useThrowError
     > 5 |     throw new Error('browser error')
         |           ^",
       "stack": [
         "useThrowError app/browser/uncaught/page.js (5:11)",
         "useErrorHook app/browser/uncaught/page.js (10:3)",
         "Page app/browser/uncaught/page.js (14:3)",
       ],
     }
    `
    )

    await expectInlineSnapshot(
      normalizeBrowserConsoleStackTrace(errorStack),
      `
     "Error: browser error
     at useThrowError 
     at useErrorHook 
     at Page"
    `
    )
  })

  test('should log stitched error for browser caught errors', async ({ browser }) => {
    await openPage(browser, next, '/browser/caught', { recordLogs: true })

    await overlay(browser).waitForNoRedbox()

    const logs = await browserLogs(browser)
    const errorLog = logs.find((log) => {
      return log.message.includes('Error: browser error')
    })!.message

    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "browser error",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": "app/browser/caught/page.js (34:11) @ useThrowError
     > 34 |     throw new Error('browser error')
          |           ^",
       "stack": [
         "useThrowError app/browser/caught/page.js (34:11)",
         "useErrorHook app/browser/caught/page.js (39:3)",
         "Thrower app/browser/caught/page.js (29:3)",
         "Inner app/browser/caught/page.js (23:7)",
         "Page app/browser/caught/page.js (43:10)",
       ],
     }
    `
    )

    await expectInlineSnapshot(
      normalizeBrowserConsoleStackTrace(errorLog),
      `
     "%o
     %s Error: browser error
     at useThrowError 
     at useErrorHook 
     at Thrower"
    `
    )
  })

  test('should log stitched error for SSR errors', async ({ browser }) => {
    let errorStack: string | undefined
    await openPage(browser, next, '/ssr', {
      beforePageLoad(page) {
        page.on('pageerror', (error) => {
          errorStack = error.stack
        })
      },
    })

    await expectRedbox(
      browser,
      `
     {
       "description": "ssr error",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": "app/ssr/page.js (4:9) @ useThrowError
     > 4 |   throw new Error('ssr error')
         |         ^",
       "stack": [
         "useThrowError app/ssr/page.js (4:9)",
         "useErrorHook app/ssr/page.js (8:3)",
         "Page app/ssr/page.js (12:3)",
       ],
     }
    `
    )

    await expectInlineSnapshot(
      normalizeBrowserConsoleStackTrace(errorStack),
      `
     "Error: ssr error
     at useThrowError 
     at useErrorHook 
     at Page"
    `
    )
  })

  test('should capture unhandled promise rejections', async ({ browser }) => {
    await openPage(browser, next, '/browser/reject-promise')

    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "string in rejected promise",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": null,
       "stack": [],
     }
    `
    )
  })
})
