// Ported from test/development/app-dir/use-cache-deadlock-probe/use-cache-deadlock-probe.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectCollapsedRedbox, expectRedbox } from '../../../../support/overlay.ts'
import { elementText } from '../element.util.ts'

const timeoutErrorMessage =
  'A `"use cache"` function took too long during prerendering. The most common cause is passing unresolved request-specific arguments, such as `params` or `searchParams`, into the cached function. Resolve the data before calling the function and pass only the values you need.\\nLearn more: https://nextjs.org/docs/messages/next-request-in-use-cache'

const deadlockMessage =
  'A `"use cache"` function is awaiting a promise created outside it. The same call completed when run in isolation, so a module-scoped value (often a top-level `Map` used to dedupe fetches) is most likely blocking it. `"use cache"` already dedupes calls with the same arguments. Remove the surrounding dedupe layer.\nLearn more: https://nextjs.org/docs/messages/next-request-in-use-cache'

function expectedTimeoutErrorMessage(route: string) {
  return `Route "${route}": ${timeoutErrorMessage}`
}

function expectedDeadlockMessage(route: string) {
  return `Route "${route}": ${deadlockMessage}`
}

// TODO: The `'use cache'` deadlock probe is disabled in dev for now. The
// streaming dev render now advances to the dynamic stage without waiting for
// cache fills, so dynamic content streams to the browser immediately instead of
// being withheld until the slowest cache fills. A fill that depends on
// dynamic-stage IO is therefore unblocked by reaching the dynamic stage rather
// than detected as a deadlock. Revisit by surfacing these deadlocks at build
// time via `next build --debug-prerender`, then re-enable (and retarget) this
// suite.
test.describe('use-cache-deadlock-probe', { skip: forceGate('TODO') }, () => {
  const next = createNextApp({
    source: 'test/development/app-dir/use-cache-deadlock-probe/use-cache-deadlock-probe.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('when a "use cache" fill hangs in the static stage due to module-scope state', () => {
    test('should show a module-scope deadlock error early', async ({ browser }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/static')

      await expectCollapsedRedbox(
        browser,
        `
       {
         "description": "Route "/static": A \`"use cache"\` function is awaiting a promise created outside it. The same call completed when run in isolation, so a module-scoped value (often a top-level \`Map\` used to dedupe fetches) is most likely blocking it. \`"use cache"\` already dedupes calls with the same arguments. Remove the surrounding dedupe layer.
Learn more: https://nextjs.org/docs/messages/next-request-in-use-cache",
         "environmentLabel": "Server",
         "label": "Console Error",
         "source": "app/static/page.tsx (6:1) @ getCachedData
       > 6 | async function getCachedData(): Promise<string> {
           | ^",
         "stack": [
           "getCachedData app/static/page.tsx (6:1)",
           "Cached app/static/page.tsx (18:24)",
           "Page app/static/page.tsx (32:10)",
         ],
       }
      `
      )

      const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

      expect(cliOutput).toContain(`Error: ${expectedDeadlockMessage('/static')}`)
    })
  })

  test.describe('when a "use cache" fill hangs in the runtime stage due to module-scope state', () => {
    test('should show a module-scope deadlock error early', async ({ browser }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/runtime')

      await expectCollapsedRedbox(
        browser,
        `
       {
         "description": "Route "/runtime": A \`"use cache"\` function is awaiting a promise created outside it. The same call completed when run in isolation, so a module-scoped value (often a top-level \`Map\` used to dedupe fetches) is most likely blocking it. \`"use cache"\` already dedupes calls with the same arguments. Remove the surrounding dedupe layer.
Learn more: https://nextjs.org/docs/messages/next-request-in-use-cache",
         "environmentLabel": "Server",
         "label": "Console Error",
         "source": "app/runtime/page.tsx (8:1) @ getCachedData
       >  8 | async function getCachedData(): Promise<string> {
            | ^",
         "stack": [
           "getCachedData app/runtime/page.tsx (8:1)",
           "Cached app/runtime/page.tsx (20:24)",
           "Page app/runtime/page.tsx (42:7)",
         ],
       }
      `
      )

      const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

      expect(cliOutput).toContain(`Error: ${expectedDeadlockMessage('/runtime')}`)
    })
  })

  test.describe('when navigating to the static page', () => {
    test('should show a deadlock error toast early', async ({ browser }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/')

      await browser.locator('a[href="/static"]').first().click()

      await expect(async () => {
        const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

        expect(cliOutput).toContain(`Error: ${expectedDeadlockMessage('/static')}`)
      }).toPass({ timeout: 30_000 })

      await expectCollapsedRedbox(
        browser,
        `
       {
         "description": "Route "/static": A \`"use cache"\` function is awaiting a promise created outside it. The same call completed when run in isolation, so a module-scoped value (often a top-level \`Map\` used to dedupe fetches) is most likely blocking it. \`"use cache"\` already dedupes calls with the same arguments. Remove the surrounding dedupe layer.
Learn more: https://nextjs.org/docs/messages/next-request-in-use-cache",
         "environmentLabel": "Server",
         "label": "Console Error",
         "source": "app/static/page.tsx (6:1) @ getCachedData
       > 6 | async function getCachedData(): Promise<string> {
           | ^",
         "stack": [
           "getCachedData app/static/page.tsx (6:1)",
           "Cached app/static/page.tsx (18:24)",
           "Page app/static/page.tsx (32:10)",
         ],
       }
      `
      )
    })
  })

  test.describe('when navigating to the runtime page', () => {
    test('should show a deadlock error toast early', async ({ browser }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/')

      await browser.locator('a[href="/runtime"]').first().click()

      await expect(async () => {
        const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

        expect(cliOutput).toContain(`Error: ${expectedDeadlockMessage('/runtime')}`)
      }).toPass({ timeout: 30_000 })

      await expectCollapsedRedbox(
        browser,
        `
       {
         "description": "Route "/runtime": A \`"use cache"\` function is awaiting a promise created outside it. The same call completed when run in isolation, so a module-scoped value (often a top-level \`Map\` used to dedupe fetches) is most likely blocking it. \`"use cache"\` already dedupes calls with the same arguments. Remove the surrounding dedupe layer.
Learn more: https://nextjs.org/docs/messages/next-request-in-use-cache",
         "environmentLabel": "Server",
         "label": "Console Error",
         "source": "app/runtime/page.tsx (8:1) @ getCachedData
       >  8 | async function getCachedData(): Promise<string> {
            | ^",
         "stack": [
           "getCachedData app/runtime/page.tsx (8:1)",
           "Cached app/runtime/page.tsx (20:24)",
           "Page app/runtime/page.tsx (42:7)",
         ],
       }
      `
      )
    })
  })

  test.describe('when a "use cache" performs long-running I/O in the dynamic stage', () => {
    test('should not time out and should not report a deadlock', async ({ browser }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/dynamic')

      expect(await elementText(browser, '#cached')).toBe('cached')

      const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

      expect(cliOutput).not.toContain(timeoutErrorMessage)
      expect(cliOutput).not.toContain(deadlockMessage)
    })
  })

  test.describe('when a "use cache" fill hangs unrelated to module scope', () => {
    test('should fall back to the regular cache-fill timeout error', async ({ browser }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      // The page genuinely hangs for the full 25s `useCacheTimeout` before
      // surfacing the redbox; `waitUntil: 'commit'` avoids racing Playwright's
      // 30s default `page.goto` timeout.
      await openPage(browser, next, '/also-hangs', { waitUntil: 'commit' })

      await expectCollapsedRedbox(
        browser,
        `
       {
         "description": "Route "/also-hangs": A \`"use cache"\` function took too long during prerendering. The most common cause is passing unresolved request-specific arguments, such as \`params\` or \`searchParams\`, into the cached function. Resolve the data before calling the function and pass only the values you need.
       Learn more: https://nextjs.org/docs/messages/next-request-in-use-cache",
         "environmentLabel": "Server",
         "label": "Console Error",
         "source": "app/also-hangs/page.tsx (5:1) @ getCachedData
       > 5 | async function getCachedData(): Promise<string> {
           | ^",
         "stack": [
           "getCachedData app/also-hangs/page.tsx (5:1)",
           "Cached app/also-hangs/page.tsx (15:24)",
           "Page app/also-hangs/page.tsx (23:10)",
         ],
       }
      `
      )

      const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

      expect(cliOutput).toContain(`Error: ${expectedTimeoutErrorMessage('/also-hangs')}`)
      expect(cliOutput).not.toContain(deadlockMessage)
    })
  })

  test.describe('when a chunk is emitted during the probe and the fill eventually settles', () => {
    test('should not report a deadlock', async ({ browser }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      // `Quick` resolves at ~11s (during the probe's window), `Slow`
      // settles the fill at ~14s. The fill aborts the probe scheduler
      // before the rescheduled idle timer can fire a second probe; the
      // first probe's verdict is suppressed by the mid-probe recovery
      // check (or, equivalently, by the abort that fires when the fill
      // settles). No deadlock should be attributed to a slow-but-working
      // cache.
      await openPage(browser, next, '/recovery')

      expect(await elementText(browser, '#slow')).toBe('slow')
      expect(await elementText(browser, '#quick')).toBe('quick')

      const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

      expect(cliOutput).not.toContain(deadlockMessage)
      expect(cliOutput).not.toContain(timeoutErrorMessage)
    })
  })

  test.describe('when a chunk is emitted during the probe and the fill stays stuck', () => {
    test('should suppress the first probe and report the deadlock from the rescheduled probe', async ({
      browser,
    }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      // `Quick` emits a chunk at ~11s, suppressing the first probe's
      // verdict via mid-probe recovery. The fill never settles (`Stuck`
      // is deadlocked), so the scheduler reschedules another probe ~10s
      // after that chunk; the second probe sees no chunks during its
      // own window and correctly reports the deadlock.
      await openPage(browser, next, '/recovery-stuck', {
        waitUntil: 'commit',
      })

      await expectRedbox(
        browser,
        `
       {
         "description": "Route "/recovery-stuck": A \`"use cache"\` function is awaiting a promise created outside it. The same call completed when run in isolation, so a module-scoped value (often a top-level \`Map\` used to dedupe fetches) is most likely blocking it. \`"use cache"\` already dedupes calls with the same arguments. Remove the surrounding dedupe layer.
Learn more: https://nextjs.org/docs/messages/next-request-in-use-cache",
         "environmentLabel": "Cache",
         "label": "Runtime Error",
         "source": "app/recovery-stuck/page.tsx (24:1) @ getCachedData
       > 24 | async function getCachedData() {
            | ^",
         "stack": [
           "getCachedData app/recovery-stuck/page.tsx (24:1)",
           "Cached app/recovery-stuck/page.tsx (41:18)",
           "Page app/recovery-stuck/page.tsx (49:10)",
         ],
       }
      `
      )

      const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

      expect(cliOutput).toContain(`Error: ${expectedDeadlockMessage('/recovery-stuck')}`)
      expect(cliOutput).not.toContain(timeoutErrorMessage)
    })
  })

  test.describe('when a private "use cache" body reads cookies and hits a module-scope deadlock', () => {
    test('should still report a deadlock — proves cookies are forwarded into the probe', async ({
      browser,
    }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/private-cookies')

      await expectCollapsedRedbox(
        browser,
        `
       {
         "description": "Route "/private-cookies": A \`"use cache"\` function is awaiting a promise created outside it. The same call completed when run in isolation, so a module-scoped value (often a top-level \`Map\` used to dedupe fetches) is most likely blocking it. \`"use cache"\` already dedupes calls with the same arguments. Remove the surrounding dedupe layer.
Learn more: https://nextjs.org/docs/messages/next-request-in-use-cache",
         "environmentLabel": "Server",
         "label": "Console Error",
         "source": "app/private-cookies/page.tsx (20:1) @ getCachedData
       > 20 | async function getCachedData(): Promise<string> {
            | ^",
         "stack": [
           "getCachedData app/private-cookies/page.tsx (20:1)",
           "Cached app/private-cookies/page.tsx (35:24)",
           "Page app/private-cookies/page.tsx (55:7)",
         ],
       }
      `
      )

      const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

      expect(cliOutput).toContain(`Error: ${expectedDeadlockMessage('/private-cookies')}`)
    })
  })
})
