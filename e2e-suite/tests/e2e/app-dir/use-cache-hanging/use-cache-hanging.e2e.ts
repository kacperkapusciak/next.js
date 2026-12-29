// Ported from test/e2e/app-dir/use-cache-hanging/use-cache-hanging.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectCollapsedRedbox, loadRepoHelper } from '../../../../support/overlay.ts'

const { expectedTimeoutErrorMessage, timeoutErrorMessage } = await loadRepoHelper<
  typeof import('../../../../../test/e2e/app-dir/use-cache-hanging-timeout-message.ts')
>('test/e2e/app-dir/use-cache-hanging-timeout-message.ts')

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('use-cache-hanging', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/use-cache-hanging/use-cache-hanging.test.ts',
    setup: {
      skipStart: !isNextDev,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test.describe('when a "use cache" fill hangs in the static stage', () => {
      test('should show an error after a timeout', async ({ browser }) => {
        const outputIndex = (await next.get<string>('cliOutput')).length
        await openPage(browser, next, '/static')

        await expectCollapsedRedbox(
          browser,
          `
         {
           "description": "Route "/static": A \`"use cache"\` function took too long during prerendering. The most common cause is passing unresolved request-specific arguments, such as \`params\` or \`searchParams\`, into the cached function. Resolve the data before calling the function and pass only the values you need.
         Learn more: https://nextjs.org/docs/messages/next-request-in-use-cache",
           "environmentLabel": "Server",
           "label": "Console Error",
           "source": "app/static/page.tsx (1:1) @ getCachedData
         > 1 | async function getCachedData(): Promise<string> {
             | ^",
           "stack": [
             "getCachedData app/static/page.tsx (1:1)",
             "Cached app/static/page.tsx (15:24)",
             "Page app/static/page.tsx (24:10)",
           ],
         }
        `
        )

        const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

        expect(cliOutput).toContain(`Error: ${expectedTimeoutErrorMessage('/static')}
    at getCachedData (app/static/page.tsx:1:1)`)
      })
    })

    test.describe('when a "use cache" fill hangs in the runtime stage', () => {
      test('should show an error after a timeout', async ({ browser }) => {
        const outputIndex = (await next.get<string>('cliOutput')).length
        await openPage(browser, next, '/runtime')

        await expectCollapsedRedbox(
          browser,
          `
         {
           "description": "Route "/runtime": A \`"use cache"\` function took too long during prerendering. The most common cause is passing unresolved request-specific arguments, such as \`params\` or \`searchParams\`, into the cached function. Resolve the data before calling the function and pass only the values you need.
         Learn more: https://nextjs.org/docs/messages/next-request-in-use-cache",
           "environmentLabel": "Server",
           "label": "Console Error",
           "source": "app/runtime/page.tsx (4:1) @ getCachedData
         > 4 | async function getCachedData(): Promise<string> {
             | ^",
           "stack": [
             "getCachedData app/runtime/page.tsx (4:1)",
             "Cached app/runtime/page.tsx (18:24)",
             "Page app/runtime/page.tsx (35:7)",
           ],
         }
        `
        )

        const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

        expect(cliOutput).toContain(`Error: ${expectedTimeoutErrorMessage('/runtime')}
    at getCachedData (app/runtime/page.tsx:4:1)`)
      })
    })

    test.describe('when a "use cache" performs long-running I/O in the dynamic stage', () => {
      test('should not time out', async ({ browser }) => {
        const outputIndex = (await next.get<string>('cliOutput')).length
        await openPage(browser, next, '/dynamic')

        await browser.locator('#cached').waitFor({ timeout: 5_000 })
        await expect(browser.locator('#cached')).toHaveText('cached')

        const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

        expect(cliOutput).not.toContain(timeoutErrorMessage)
      })
    })
  } else {
    test.describe('when a "use cache" fill hangs during prerendering', () => {
      test('should fail the build with a timeout error', async () => {
        expect(
          await next.call('start').then(
            () => 'started',
            () => 'failed'
          )
        ).toBe('failed')

        if (isTurbopack) {
          const expected = `Error: ${expectedTimeoutErrorMessage('/static')}
    at <unknown> (app/static/page.tsx:1:1)`
          // Vercel removes indentation from build log lines.
          const normalize = (output: string) =>
            isNextDeploy ? output.replace(/^[ \t]+/gm, '') : output
          expect(normalize(await next.get<string>('cliOutput'))).toContain(normalize(expected))
        } else {
          // Webpack production builds don't have source maps by default.
          expect(await next.get<string>('cliOutput')).toContain(
            expectedTimeoutErrorMessage('/static')
          )
        }
      })
    })
  }
})
