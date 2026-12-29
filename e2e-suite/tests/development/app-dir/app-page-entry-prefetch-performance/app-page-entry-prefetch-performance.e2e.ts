// Ported from test/development/app-dir/app-page-entry-prefetch-performance/app-page-entry-prefetch-performance.test.ts
// Sandbox: fresh webpack
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const backgroundRoutes = [
  '/contacts',
  '/emails',
  '/templates',
  '/workflows',
  '/metrics',
  '/logs',
  '/api-keys',
  '/domain',
  '/webhooks',
  '/integrations',
  '/smtp',
  '/settings',
]

test.describe('app-page entry prefetch performance', () => {
  const traceEnv = process.env.NEXT_TURBOPACK_TRACING
    ? {
        NEXT_TURBOPACK_TRACING: process.env.NEXT_TURBOPACK_TRACING,
        ...(process.env.NEXT_TURBOPACK_TRACING_PATH
          ? { NEXT_TURBOPACK_TRACING_PATH: process.env.NEXT_TURBOPACK_TRACING_PATH }
          : {}),
      }
    : {}

  const next = createNextApp({
    source:
      'test/development/app-dir/app-page-entry-prefetch-performance/app-page-entry-prefetch-performance.test.ts',
    setup: { env: traceEnv, skipStart: true },
  })
  test.beforeAll(async () => {
    await next.start()
    await next.call('start')
  })
  test.afterAll(() => next.stop())

  if (!isTurbopack) {
    test('renders the route-specific app-page entry', async () => {
      const response = await fetch(next.url + '/dashboard/agent-inbox')
      const $ = cheerio.load(await response.text())
      expect($('#agent-inbox').text()).toBe('agent-inbox')
    })

    test.skip('requires Turbopack tracing', () => {})
    return
  }

  test('navigates to agent inbox with many visible route prefetches', async ({ browser }) => {
    await openPage(browser, next, '/dashboard')

    expect(await browser.evaluate(`document.querySelectorAll('nav a').length`)).toBe(14)
    await expect(browser.locator('#overview').first()).toHaveText('overview')
    expect(await browser.evaluate(`document.querySelectorAll('link[rel="icon"]').length`)).toBe(1)

    // Link viewport prefetches are production-only in this checkout. Start the
    // same endpoint compilation batch explicitly so the development benchmark
    // deterministically models the source application's partial prefetching.
    const batchStart = performance.now()
    const backgroundCompilations = Promise.all(
      backgroundRoutes.map(async (pathname) => {
        const response = await fetch(`${next.url}/dashboard${pathname}`)
        expect(response.status).toBe(200)
        await response.arrayBuffer()
      })
    )

    await browser.evaluate(`window.__navigationStart = performance.now()`)
    await browser.locator('a[href="/dashboard/agent-inbox"]').first().click()
    await browser.locator('#agent-inbox').first().waitFor({ timeout: 10_000 })

    const elapsed = await browser.evaluate<number>(`performance.now() - window.__navigationStart`)
    await backgroundCompilations
    const batchElapsed = performance.now() - batchStart

    console.log(
      `cold agent-inbox navigation under route compilation load: ${elapsed.toFixed(2)} ms`
    )
    console.log(`12-route app-page compilation batch: ${batchElapsed.toFixed(2)} ms`)
  })
})
