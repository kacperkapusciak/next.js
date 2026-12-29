// Ported from test/e2e/app-dir/concurrent-router-queue/concurrent-router-queue.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { expectGateLazy } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

const NOT_IMPLEMENTED_ERROR =
  'Not implemented: this behavior is not yet supported when ' +
  '`experimental.concurrentRouterQueue` is enabled.'

// `experimental.concurrentRouterQueue` swaps the router's entry-point modules
// (the navigator and the callServer action door) for the concurrent
// implementations at the bundler level. The concurrent implementations are
// currently stubs that throw a single distinctive error from every operation,
// so this suite verifies the fork wiring: the app boots on the concurrent
// modules without touching them, and every old-world entry point fails
// loudly instead of silently running the sequential implementation.
test.describe('concurrent-router-queue', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/concurrent-router-queue/concurrent-router-queue.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Not gated: a clean hydration is expected in both states of the flag.
  test('hydrates cleanly without invoking the forked entry points', async ({ browser }) => {
    // `pushErrorAsConsoleLog` records uncaught page errors into the console
    // log capture, which works in both dev and start modes.
    await openPage(browser, next, '/', { pushErrorAsConsoleLog: true })
    await expect(browser.locator('#home')).toHaveText('home')
    // Hydration is complete once the client components are interactive.
    await browser.locator('#invoke-action').waitFor({ timeout: 10_000 })
    // Nothing at boot may call into the stubs (or fail in any other way).
    const errors = (await browserLogs(browser)).filter((log) => log.source === 'error')
    expect(errors).toEqual([])
  })

  // The stubs only throw when the fork is active; with the flag off, the
  // sequential router handles the navigation and the test fails its
  // expectations — which is what the gate asserts on the axis-A run.
  test('fails loudly on link navigation', async ({ browser }) => {
    await expectGateLazy(next, 'concurrentRouterQueue')
    await openPage(browser, next, '/', { pushErrorAsConsoleLog: true })
    await browser.locator('#invoke-action').waitFor({ timeout: 10_000 })

    await browser.locator('#to-target-page').click()

    // The stub throws synchronously inside the click handler, which surfaces
    // as an uncaught page error. Wait for it to confirm the click was
    // processed.
    await expect
      .poll(
        async () =>
          (await browserLogs(browser)).filter(
            (log) => log.source === 'error' && log.message.includes(NOT_IMPLEMENTED_ERROR)
          ).length,
        { timeout: 3_000 }
      )
      .toBeGreaterThan(0)

    // No navigation happened, soft or hard: Link calls preventDefault()
    // before dispatching, and the stub throws before any router state or
    // pending-URL bookkeeping, so there is no fallback hard navigation.
    expect(new URL(await browser.url()).pathname).toBe('/')
    // The home page is still rendered; the target page never appears.
    await expect(browser.locator('#home')).toHaveText('home')
    expect(await browser.locator('#target-page').count()).toBe(0)
  })

  test('fails loudly on server action invocation', async ({ browser }) => {
    await expectGateLazy(next, 'concurrentRouterQueue')
    await openPage(browser, next, '/')
    await browser.locator('#invoke-action').waitFor({ timeout: 10_000 })

    await browser.locator('#invoke-action').click()

    // callServer is async, so the stub surfaces as a rejection of the promise
    // returned to the action caller, which the fixture renders. The result
    // element is empty (and hidden) until the rejection renders, so
    // `waitFor` waits for it to appear.
    const result = browser.locator('#action-result')
    await result.waitFor({ timeout: 5_000 })
    expect(await result.textContent()).toBe(`rejected: ${NOT_IMPLEMENTED_ERROR}`)
  })
})
