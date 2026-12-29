// Ported from test/e2e/app-dir/prefetch-cross-origin/prefetch-cross-origin.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('cross-origin prefetch', { skip: forceGate('prefetching') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/prefetch-cross-origin/prefetch-cross-origin.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('keeps the flight prefetch on the app origin for an href with a repeated slash', async ({
    browser,
  }) => {
    const externalHost = 'next-data-api-endpoint.vercel.app'
    const appOrigin = new URL(next.url).origin
    const flightRequests: {
      url: string
      method: string
      headers: Record<string, string>
    }[] = []
    // The href `/t/..//<externalHost>/api/allowed-cross-origin` resolves to a
    // same-origin URL whose pathname is `//<externalHost>/api/...`. The
    // prefetch must request that pathname on the app's origin. It must never
    // reach <externalHost>, even though the pathname looks like a
    // scheme-relative URL. User-controlled values in search params are valid
    // application code and must be supported.
    await openPage(
      browser,
      next,
      `/?tag=${encodeURIComponent(`..//${externalHost}/api/allowed-cross-origin`)}`,
      {
        beforePageLoad(page) {
          page.on('request', (request) => {
            const headers = request.headers()
            if (headers['rsc'] === '1') {
              flightRequests.push({
                url: request.url(),
                method: request.method(),
                headers,
              })
            }
          })
        },
      }
    )

    // The prefetch is issued after hydration. Wait for it, so the assertions
    // below run against the request that was actually sent.
    await expect.poll(() => flightRequests.length, { timeout: 3_000 }).toBeGreaterThanOrEqual(1)

    const prefetchUrl = new URL(flightRequests[0].url)
    expect(prefetchUrl.origin).toBe(appOrigin)
    expect(prefetchUrl.pathname).toBe(`//${externalHost}/api/allowed-cross-origin`)
    expect(prefetchUrl.searchParams.has('_rsc')).toBe(true)
    expect(flightRequests[0]).toEqual({
      url: expect.any(String),
      method: 'GET',
      // The exact shape isn't relevant.
      headers: expect.objectContaining({
        rsc: '1',
        'next-router-segment-prefetch': '/_tree',
        'next-router-prefetch': '1',
      }),
    })

    // No flight request, including redirect hops, may leave the app's origin.
    for (const flightRequest of flightRequests) {
      expect(new URL(flightRequest.url).origin).toBe(appOrigin)
    }
  })
})
