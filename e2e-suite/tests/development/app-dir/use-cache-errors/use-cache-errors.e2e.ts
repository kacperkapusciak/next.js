// Ported from test/development/app-dir/use-cache-errors/use-cache-errors.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox, overlay } from '../../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)
const cacheComponentsEnabled = process.env.__NEXT_CACHE_COMPONENTS === 'true'

test.describe('use-cache-errors', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/use-cache-errors/use-cache-errors.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not show a false-positive compiler error about a misplaced "use cache" directive', async ({
    browser,
  }) => {
    // This is a regression test to ensure that an injected React Refresh
    // statement (`var _s = __turbopack_context__.k.signature`) does not
    // interfere with our "use cache" directive misplacement detection.
    await openPage(browser, next, '/')
    await overlay(browser).waitForNoRedbox()
  })

  test('should show a runtime error when calling the incorrectly used cache function', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.locator('#action-button').click()
    if (isRspack) {
      // TODO: the source is missing and the stack leaks rspack internals
      await expectRedbox(
        browser,
        `
       {
         "description": "Attempted to call useStuff() from the server but useStuff is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.",
         "environmentLabel": "Cache",
         "label": "Runtime Error",
         "source": null,
         "stack": [
           "<FIXME-file-protocol>",
           "useCachedStuff about:/Cache/webpack-internal:///(action-browser)/app/module-with-use-cache.ts (25:68)",
           "Page ./app/page.tsx",
         ],
       }
      `
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "description": "Attempted to call useStuff() from the server but useStuff is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.",
         "environmentLabel": "Cache",
         "label": "Runtime Error",
         "source": "app/module-with-use-cache.ts (16:18) @ useCachedStuff
       > 16 |   return useStuff()
            |                  ^",
         "stack": [
           "useCachedStuff app/module-with-use-cache.ts (16:18)",
           "Page app/page.tsx (22:10)",
         ],
       }
      `
      )
    }
  })

  test('should not leak generated internal cache function names in call stacks', async ({
    browser,
  }) => {
    await openPage(browser, next, '/anonymous')

    if (cacheComponentsEnabled) {
      if (isTurbopack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "kaputt!",
           "environmentLabel": "Cache",
           "label": "Runtime Error",
           "source": "app/anonymous/page.tsx (4:11) @ <anonymous>
         > 4 |     throw new Error('kaputt!')
             |           ^",
           "stack": [
             "<anonymous> app/anonymous/page.tsx (4:11)",
           ],
         }
        `
        )
      } else {
        await expectRedbox(
          browser,
          `
         {
           "description": "kaputt!",
           "environmentLabel": "Cache",
           "label": "Runtime Error",
           "source": "app/anonymous/page.tsx (4:11) @ eval
         > 4 |     throw new Error('kaputt!')
             |           ^",
           "stack": [
             "eval app/anonymous/page.tsx (4:11)",
           ],
         }
        `
        )
      }
    } else {
      if (isTurbopack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "kaputt!",
           "environmentLabel": "Cache",
           "label": "Runtime Error",
           "source": "app/anonymous/page.tsx (4:11) @ <anonymous>
         > 4 |     throw new Error('kaputt!')
             |           ^",
           "stack": [
             "<anonymous> app/anonymous/page.tsx (4:11)",
           ],
         }
        `
        )
      } else {
        await expectRedbox(
          browser,
          `
         {
           "description": "kaputt!",
           "environmentLabel": "Cache",
           "label": "Runtime Error",
           "source": "app/anonymous/page.tsx (4:11) @ eval
         > 4 |     throw new Error('kaputt!')
             |           ^",
           "stack": [
             "eval app/anonymous/page.tsx (4:11)",
           ],
         }
        `
        )
      }
    }
  })
})
