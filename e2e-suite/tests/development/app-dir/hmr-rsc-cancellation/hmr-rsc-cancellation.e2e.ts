// Ported from test/development/app-dir/hmr-rsc-cancellation/hmr-rsc-cancellation.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { parseValidationMessages, waitForValidation } = await loadRepoHelper<
  typeof import('../../../../../test/lib/e2e-utils/instant-validation.ts')
>('test/lib/e2e-utils/instant-validation.ts')

const cacheComponentsEnabled = process.env.__NEXT_CACHE_COMPONENTS === 'true'

async function assertNoConsoleErrors(browser: Browser) {
  const logs = await browserLogs(browser)
  const warningsAndErrors = logs.filter((log) => {
    return (
      log.source === 'warning' ||
      (log.source === 'error' &&
        // These are expected when we visit 404 pages.
        !log.message.startsWith(
          'Failed to load resource: the server responded with a status of 404'
        ))
    )
  })

  expect(warningsAndErrors).toEqual([])
}

test.describe('hmr-rsc-cancellation', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/hmr-rsc-cancellation/hmr-rsc-cancellation.test.ts',
    setup: {
      skipStart: true,
      // Emit `<VALIDATION_MESSAGE>` markers so the server-side validation-skip
      // can be asserted.
      env: { NEXT_TEST_LOG_VALIDATION: '1' },
    },
  })

  let pristinePage: string
  let pristineConfig: string

  test.beforeAll(async () => {
    await next.start()
    pristinePage = await next.call<string>('readFile', 'app/page.tsx')
    pristineConfig = await next.call<string>('readFile', 'next.config.js')
  })
  test.afterAll(() => next.stop())

  test.afterEach(async () => {
    await next.call('stop')
    // Restore the fixture so each test starts from the same baseline.
    await next.patchFile('app/page.tsx', pristinePage)
    await next.patchFile('next.config.js', pristineConfig)
  })

  // Records each HMR RSC request's aborted/settled state, and a sentinel that
  // is cleared if the page hard-reloads (so we can assert cancellation never
  // triggers a reload).
  async function instrumentBrowser(browser: Browser) {
    await browser.evaluate(() => {
      const requests: Array<{ aborted: boolean; settled: boolean }> = []
      ;(window as any).__hmrRequests = requests
      ;(window as any).__reloadSentinel = true
      const originalFetch = window.fetch
      window.fetch = (input: any, init: any) => {
        const headers = new Headers(init?.headers)
        if (headers.get('next-hmr-refresh') === '1') {
          const record = {
            aborted: init?.signal?.aborted ?? false,
            settled: false,
          }
          requests.push(record)
          init?.signal?.addEventListener(
            'abort',
            () => {
              record.aborted = true
            },
            { once: true }
          )
          const result = originalFetch(input, init)
          result.then(
            () => {
              record.settled = true
            },
            () => {
              record.settled = true
            }
          )
          return result
        }
        return originalFetch(input, init)
      }
      return null
    })
  }

  function readResult(browser: Browser) {
    return browser.evaluate(() => ({
      requests: (window as any).__hmrRequests as Array<{
        aborted: boolean
        settled: boolean
      }>,
      reloaded: (window as any).__reloadSentinel !== true,
    }))
  }

  const countRequests = (browser: Browser) =>
    browser.evaluate(() => (window as any).__hmrRequests.length as number)

  const readCliOutput = () => next.get<string>('cliOutput')

  function expectCleanCliOutput(output: string) {
    expect(output).not.toContain('Failed to fetch RSC payload')
    expect(output).not.toContain('Cannot write to a closing writable stream')
    expect(output).not.toContain('unhandledRejection')
  }

  async function expectDynamic(browser: Browser, text: string, timeout = 3_000) {
    const dynamic = browser.locator('#dynamic').first()
    await dynamic.waitFor({ timeout: 5_000 })
    await expect(dynamic).toHaveText(text, { timeout })
  }

  async function expectSupersededRequestAborted(browser: Browser) {
    await expect(async () => {
      const { requests, reloaded } = await readResult(browser)
      expect(reloaded).toBe(false)
      // Two refreshes: the superseded one was aborted, the newest committed.
      expect(requests).toMatchObject([
        { aborted: true, settled: true },
        { aborted: false, settled: true },
      ])
    }).toPass({ timeout: 3_000 })
  }

  // The markers `DynamicMarker` logs when React renders it. The dev server
  // forwards server-component logs to the browser console, so we read them from
  // there. A render aborted before React reaches the child logs nothing for its
  // marker.
  async function renderedMarkers(browser: Browser): Promise<string[]> {
    const logs = await browserLogs(browser)
    return logs.flatMap((entry) => {
      const match = entry.message.match(/\[hmr-rsc-cancellation\] rendered (\w+)/)
      return match ? [match[1]] : []
    })
  }

  test('cancels a superseded Server Components HMR request', async ({ browser }) => {
    await next.call('start')
    await openPage(browser, next, '/', { pushErrorAsConsoleLog: true })
    await expectDynamic(browser, 'initial')
    await instrumentBrowser(browser)
    const cliStart = (await readCliOutput()).length

    // Request A: a slow refresh whose dynamic content keeps streaming.
    await next.patchFile('app/page.tsx', (src) =>
      src!
        .replace(/const dynamicMarker = '[^']*'/, "const dynamicMarker = 'slow'")
        .replace(/const dynamicDelayMs = \d+/, 'const dynamicDelayMs = 5000')
    )
    await expect.poll(() => countRequests(browser), { timeout: 3_000 }).toBe(1)

    // Request B supersedes A, aborting it.
    await next.patchFile('app/page.tsx', (src) =>
      src!
        .replace(/const dynamicMarker = '[^']*'/, "const dynamicMarker = 'latest'")
        .replace(/const dynamicDelayMs = \d+/, 'const dynamicDelayMs = 0')
    )
    await expectDynamic(browser, 'latest')

    await expectSupersededRequestAborted(browser)
    await assertNoConsoleErrors(browser)
    expectCleanCliOutput((await readCliOutput()).slice(cliStart))
  })

  test('does not surface an error when a partially committed render is superseded', async ({
    browser,
  }) => {
    await next.call('start')
    await openPage(browser, next, '/', { pushErrorAsConsoleLog: true })
    await expectDynamic(browser, 'initial')
    await instrumentBrowser(browser)
    const cliStart = (await readCliOutput()).length

    // Request A: remount the Suspense boundary (new key) with a slow dynamic.
    // The remounted boundary has no prior content, so React commits it showing
    // its fallback while the dynamic row streams — the tree is partially
    // committed and on screen.
    await next.patchFile('app/page.tsx', (src) =>
      src!
        .replace(/const boundaryKey = '[^']*'/, "const boundaryKey = 'a'")
        .replace(/const dynamicMarker = '[^']*'/, "const dynamicMarker = 'slow'")
        .replace(/const dynamicDelayMs = \d+/, 'const dynamicDelayMs = 5000')
    )
    await expectDynamic(browser, 'loading')

    // Request B supersedes A, keeping the same boundary key so B reuses the
    // committed boundary that is showing A's fallback. A's aborted dynamic row
    // must halt (suspend) rather than reject into that mounted boundary.
    await next.patchFile('app/page.tsx', (src) =>
      src!
        .replace(/const dynamicMarker = '[^']*'/, "const dynamicMarker = 'latest'")
        .replace(/const dynamicDelayMs = \d+/, 'const dynamicDelayMs = 0')
    )
    await expectDynamic(browser, 'latest')

    await expectSupersededRequestAborted(browser)
    await assertNoConsoleErrors(browser)
    expectCleanCliOutput((await readCliOutput()).slice(cliStart))
  })

  test('preserves existing behavior when cancellation is disabled', async ({ browser }) => {
    await next.patchFile('next.config.js', (src) =>
      src!.replace(
        'serverComponentsHmrCancellation: true',
        'serverComponentsHmrCancellation: false'
      )
    )
    await next.call('start')
    await openPage(browser, next, '/', { pushErrorAsConsoleLog: true })
    await expectDynamic(browser, 'initial')
    await instrumentBrowser(browser)

    await next.patchFile('app/page.tsx', (src) =>
      src!
        .replace(/const dynamicMarker = '[^']*'/, "const dynamicMarker = 'slow'")
        .replace(/const dynamicDelayMs = \d+/, 'const dynamicDelayMs = 1000')
    )
    await expect.poll(() => countRequests(browser), { timeout: 3_000 }).toBe(1)

    await next.patchFile('app/page.tsx', (src) =>
      src!
        .replace(/const dynamicMarker = '[^']*'/, "const dynamicMarker = 'latest'")
        .replace(/const dynamicDelayMs = \d+/, 'const dynamicDelayMs = 0')
    )
    // With cancellation disabled, neither refresh is aborted; both run to
    // completion. Which marker ends up committed is a race (the superseded
    // refresh can still finish and clobber the newest), so we assert only that
    // both requests ran, unaborted, rather than the final DOM.
    await expect
      .poll(async () => (await readResult(browser)).requests, { timeout: 3_000 })
      .toMatchObject([
        { aborted: false, settled: true },
        { aborted: false, settled: true },
      ])
  })

  test("aborts the superseded refresh's render server-side", async ({ browser }) => {
    await next.call('start')
    await openPage(browser, next, '/', { pushErrorAsConsoleLog: true })
    await expectDynamic(browser, 'initial')
    if (cacheComponentsEnabled) {
      // Loading the page triggers a validation, which is detached from the
      // response and can write its markers long after the page has rendered.
      // Wait for it to finish before recording the CLI position below,
      // otherwise those markers can land in the window the assertions read and
      // the expected sequence of refresh events no longer matches.
      await waitForValidation(await browser.url(), () => next.cliOutput)
    }
    await instrumentBrowser(browser)
    const cliStart = (await readCliOutput()).length

    // Request A: a slow refresh that stays in flight until B supersedes it.
    await next.patchFile('app/page.tsx', (src) =>
      src!
        .replace(/const dynamicMarker = '[^']*'/, "const dynamicMarker = 'slow'")
        .replace(/const dynamicDelayMs = \d+/, 'const dynamicDelayMs = 5000')
    )
    await expect.poll(() => countRequests(browser), { timeout: 3_000 }).toBe(1)

    // Request B changes only the marker, so it keeps A's slow delay while
    // superseding it. By the time B commits, A's delay has elapsed: had A's
    // render not been aborted, `DynamicMarker` would already have rendered and
    // logged `slow`.
    await next.patchFile('app/page.tsx', (src) =>
      src!.replace(/const dynamicMarker = '[^']*'/, "const dynamicMarker = 'latest'")
    )
    await expectDynamic(browser, 'latest', 10_000)

    await expect(async () => {
      const markers = await renderedMarkers(browser)
      // The superseding refresh rendered; the superseded refresh's render was
      // aborted before React reached `DynamicMarker`, so it never logged.
      expect(markers).toContain('latest')
      expect(markers).not.toContain('slow')
    }).toPass({ timeout: 10_000 })

    if (cacheComponentsEnabled) {
      // On the Cache Components staged render the superseded refresh also skips
      // its detached validation: it emits `validation_aborted` and never a
      // start/end pair, while the committed refresh validates normally.
      await expect(async () => {
        const events = parseValidationMessages((await readCliOutput()).slice(cliStart))
        expect(events).toMatchObject([
          { type: 'validation_aborted' },
          { type: 'validation_start' },
          { type: 'validation_end' },
        ])
        expect(events[0].requestId).not.toBe(events[1].requestId)
      }).toPass({ timeout: 10_000 })
    }

    await assertNoConsoleErrors(browser)
    expectCleanCliOutput((await readCliOutput()).slice(cliStart))
  })
})
