// Ported from test/development/app-dir/hmr-trace-timing/hmr-trace-timing.test.ts
// Sandbox: fresh
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { expectTraceEventContract, parseTraceFile } = await loadRepoHelper<
  typeof import('../../../../../test/lib/parse-trace-file.ts')
>('test/lib/parse-trace-file.ts')

// The helper asserts through the global `expect`, which is Jest's here and only
// works while Jest's own state is in place.
function checkTraceEventContract(events: Parameters<typeof expectTraceEventContract>[0]) {
  const globals = globalThis as { expect?: unknown }
  const previous = globals.expect
  globals.expect = expect
  try {
    expectTraceEventContract(events)
  } finally {
    globals.expect = previous
  }
}

test.describe('render-path tracing', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/hmr-trace-timing/hmr-trace-timing.test.ts',
    setup: {
      env: {
        // Give the child time to flush response-close spans before SIGKILL.
        NEXT_EXIT_TIMEOUT_MS: '30000',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (!isNextDev) {
    test('should be skipped in production', () => {})
    return
  }

  const renderText = async (pathname: string) =>
    cheerio
      .load(await (await fetch(next.url + pathname)).text())('p')
      .text()

  test('records startup, compilation and backdated request spans across an edit', async ({
    browser,
  }) => {
    expect(await renderText('/')).toBe('hello world')

    await openPage(browser, next, '/')
    await browser.evaluate(() => {
      const page = window as any
      page.__hmrDocument = true
      page.__NEXT_HMR_LATENCY_CB = (latency: number) => {
        page.__hmrLatency = latency
      }
      return null
    })
    const editStartedAt = Date.now()
    await next.patchFile('app/page.tsx', (content) =>
      content!.replace('hello world', 'hello after edit')
    )
    await expect(async () => {
      expect(await browser.locator('p').first().textContent()).toBe('hello after edit')
      expect(await browser.evaluate('window.__hmrDocument')).toBe(true)
      expect(await browser.evaluate('window.__hmrLatency ?? null')).toEqual(expect.any(Number))
    }).toPass({ timeout: 3_000 })
    const editFinishedAt = Date.now()
    const clientLatency = await browser.evaluate<number>('window.__hmrLatency')
    // The source closes the page here, which also ends its HMR connection.
    await browser.goto('about:blank')
    expect(await renderText('/')).toBe('hello after edit')
    const slowRequestStartedAt = Date.now()
    expect(await renderText('/slow')).toBe('slow page')
    const slowRequestFinishedAt = Date.now()

    // File existence alone is not evidence of request tracing: it may already
    // contain compilation spans. Stopping also flushes the response-close tail.
    await next.call('stop', 'SIGTERM')
    const { events, eventsByName } = parseTraceFile(join(next.testDir, '.next/dev/trace'))
    checkTraceEventContract(events)
    expect(existsSync(join(next.testDir, '.next/dev/trace-build'))).toBe(false)

    const startup = eventsByName.get('start-dev-server') ?? []
    expect(startup).toHaveLength(1)
    expect(startup[0].parentId).toBeUndefined()
    expect(eventsByName.get('compile-path')?.length).toBeGreaterThan(0)

    const clientEvents = eventsByName.get('client-hmr-latency') ?? []
    const clientEvent = clientEvents
      .filter(
        (event) =>
          event.tags!.page === '/' &&
          event.startTime !== undefined &&
          event.startTime >= editStartedAt - 10 &&
          event.startTime <= editFinishedAt
      )
      .at(-1)!
    expect(clientEvent).toBeDefined()
    expect(clientEvent.duration).toBe(clientLatency * 1000)
    expect(clientEvent.tags!.isPageHidden).toEqual(expect.any(Boolean))
    expect(events.find((event) => event.id === clientEvent.parentId)?.name).toBe('hot-reloader')
    expect(clientEvent.traceId).toBe(startup[0].traceId)

    const slowRender = eventsByName
      .get('render-path')
      ?.find((event) => event.tags?.path === '/slow')
    expect(slowRender).toBeDefined()
    // A deliberately delayed render distinguishes microseconds from ms/ns.
    expect(slowRender!.duration).toBeGreaterThanOrEqual(150_000)
    expect(slowRender!.parentId).toBe(startup[0].id)
    expect(slowRender!.traceId).toBe(startup[0].traceId)
    // The recorded interval belongs inside the slow request, not after it.
    expect(slowRender!.startTime).toBeGreaterThanOrEqual(slowRequestStartedAt - 10)
    expect(slowRender!.startTime! + slowRender!.duration / 1000).toBeLessThanOrEqual(
      slowRequestFinishedAt + 10
    )
  })
})
