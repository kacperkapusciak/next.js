// Ported from test/e2e/app-dir/use-cache-hanging/use-cache-hanging-navigation.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectCollapsedRedbox, loadRepoHelper } from '../../../../support/overlay.ts'

const { expectedTimeoutErrorMessage } = await loadRepoHelper<
  typeof import('../../../../../test/e2e/app-dir/use-cache-hanging-timeout-message.ts')
>('test/e2e/app-dir/use-cache-hanging-timeout-message.ts')

// Client navigation diagnostics only run against the dev server.
test.describe('use-cache-hanging', { skip: forceGate('dev') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/use-cache-hanging/use-cache-hanging-navigation.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('when navigating to the static page', () => {
    test('should show an error toast after a timeout', async ({ browser }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/')

      await browser.locator('a[href="/static"]').click()

      await expect(async () => {
        const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

        expect(cliOutput).toContain(`Error: ${expectedTimeoutErrorMessage('/static')}
    at getCachedData (app/static/page.tsx:1:1)`)
      }).toPass({ timeout: 20_000 })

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
    })
  })

  test.describe('when navigating to the runtime page', () => {
    test('should show an error toast after a timeout', async ({ browser }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/')

      await browser.locator('a[href="/runtime"]').click()

      await expect(async () => {
        const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

        expect(cliOutput).toContain(`Error: ${expectedTimeoutErrorMessage('/runtime')}
    at getCachedData (app/runtime/page.tsx:4:1)`)
      }).toPass({ timeout: 20_000 })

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
    })
  })
})
