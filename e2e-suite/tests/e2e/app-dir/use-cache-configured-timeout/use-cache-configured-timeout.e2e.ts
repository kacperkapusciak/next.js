// Ported from test/e2e/app-dir/use-cache-configured-timeout/use-cache-configured-timeout.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox } from '../../../../support/overlay.ts'

const timeoutErrorMessage =
  'A `"use cache"` function took too long during prerendering. The most common cause is passing unresolved request-specific arguments, such as `params` or `searchParams`, into the cached function. Resolve the data before calling the function and pass only the values you need.\nLearn more: https://nextjs.org/docs/messages/next-request-in-use-cache'

function expectedTimeoutErrorMessage(route: string) {
  return `Route "${route}": ${timeoutErrorMessage}`
}

test.describe('use-cache-configured-timeout', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/use-cache-configured-timeout/use-cache-configured-timeout.test.ts',
    setup: {
      skipStart: !isNextDev,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test.describe('when a "use cache" fill is below the configured dev `useCacheTimeout`', () => {
      test('should not clamp the dev timeout and allow the cache fill to complete', async ({
        browser,
      }) => {
        const outputIndex = (await next.get<string>('cliOutput')).length
        await openPage(browser, next, '/below-dev-timeout')

        await expect(browser.locator('#result')).toHaveText('cached')

        const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

        expect(cliOutput).not.toContain(timeoutErrorMessage)
      })
    })

    test.describe('when a "use cache" fill exceeds the configured dev `useCacheTimeout`', () => {
      test('should apply the configured timeout and show the error', async ({ browser }) => {
        const outputIndex = (await next.get<string>('cliOutput')).length
        await openPage(browser, next, '/above-dev-timeout')

        await expectRedbox(
          browser,
          `
         {
           "description": "Route "/above-dev-timeout": A \`"use cache"\` function took too long during prerendering. The most common cause is passing unresolved request-specific arguments, such as \`params\` or \`searchParams\`, into the cached function. Resolve the data before calling the function and pass only the values you need.
         Learn more: https://nextjs.org/docs/messages/next-request-in-use-cache",
           "environmentLabel": "Cache",
           "label": "Runtime Error",
           "source": "app/above-dev-timeout/page.tsx (4:1) @ getCachedData
         > 4 | async function getCachedData(): Promise<string> {
             | ^",
           "stack": [
             "getCachedData app/above-dev-timeout/page.tsx (4:1)",
             "Cached app/above-dev-timeout/page.tsx (13:22)",
             "Page app/above-dev-timeout/page.tsx (19:10)",
           ],
         }
        `
        )

        const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

        expect(cliOutput).toContain(expectedTimeoutErrorMessage('/above-dev-timeout'))
      })
    })
  } else {
    test.describe('when `experimental.useCacheTimeout` exceeds `staticPageGenerationTimeout` during prerendering', () => {
      test('should clamp the build timeout and fail both pages with a timeout error', async () => {
        expect(
          await next.call('start').then(
            () => 'started',
            () => 'failed'
          )
        ).toBe('failed')

        expect(await next.get<string>('cliOutput')).toContain(timeoutErrorMessage)
        expect(await next.get<string>('cliOutput')).toContain(
          'Error occurred prerendering page "/below-dev-timeout"'
        )
        expect(await next.get<string>('cliOutput')).toContain(
          'Error occurred prerendering page "/above-dev-timeout"'
        )
      })
    })
  }
})
