// Ported from test/e2e/turbopack-worker-asset-prefix/turbopack-worker-asset-prefix.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const source = 'test/e2e/turbopack-worker-asset-prefix/turbopack-worker-asset-prefix.test.ts'

// CORS so cross-origin script tags from `assetPrefix` can be fetched. Workers
// are NOT covered by CORS — `new Worker(crossOriginUrl)` is rejected
// regardless — so this only unblocks regular script loading.
const corsHeadersConfig = `
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }],
      },
    ]
  },`

/**
 * Real cross-origin setup: the page is served at `http://localhost:PORT/`,
 * `assetPrefix` points to `http://127.0.0.1:PORT` (different origin —
 * browsers treat `localhost` and `127.0.0.1` as distinct origins). Both
 * resolve to the same Next.js server bound to all interfaces.
 *
 * The fixture intercepts `new Worker()` to capture the URL the turbopack
 * runtime helper resolved from `turbopackWorkerAssetPrefix`, so each test
 * can assert on that URL directly.
 */
// `experimental.turbopackWorkerAssetPrefix` is turbopack-only.
// Deploy mode exclusion: This suite models cross-origin loading with `localhost` and `127.0.0.1` on a local port.
test.describe('turbopack-worker-asset-prefix', { skip: forceGate('turbopack && !deploy') }, () => {
  test.describe('without turbopackWorkerAssetPrefix (cross-origin assetPrefix)', () => {
    const next = createNextApp({ source, setup: { skipStart: true, forcedPort: 'random' } })

    test.beforeAll(async () => {
      await next.start()
      const port = await next.get<string>('forcedPort')
      await next.patchFile(
        'next.config.js',
        `module.exports = {
  assetPrefix: 'http://127.0.0.1:${port}',${corsHeadersConfig}
}`
      )
      await next.call('start')
    })
    test.afterAll(() => next.stop())

    test('Worker URL inherits assetPrefix and the browser rejects construction', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      const forcedPort = await next.get<string>('forcedPort')

      const workerUrl = browser.locator('#worker-ctor-url')
      await workerUrl.waitFor({ timeout: 5_000 })
      await expect(async () => {
        const url = await workerUrl.textContent()
        expect(url).toContain('http://127.0.0.1:')
        expect(url).toContain(`:${forcedPort}/`)
      }).toPass({ timeout: 3_000 })

      // Cross-origin Worker construction throws SecurityError synchronously.
      const workerError = browser.locator('#worker-ctor-error')
      await workerError.waitFor({ timeout: 5_000 })
      await expect(workerError).toHaveText('SecurityError', { timeout: 3_000 })
    })
  })

  test.describe('with turbopackWorkerAssetPrefix overriding assetPrefix', () => {
    const next = createNextApp({ source, setup: { skipStart: true, forcedPort: 'random' } })

    test.beforeAll(async () => {
      await next.start()
      const port = await next.get<string>('forcedPort')
      await next.patchFile(
        'next.config.js',
        `module.exports = {
  assetPrefix: 'http://127.0.0.1:${port}',
  experimental: {
    // Route Worker URLs through the page's own origin
    // ('http://localhost:PORT') instead of the cross-origin assetPrefix.
    turbopackWorkerAssetPrefix: 'http://localhost:${port}',
  },${corsHeadersConfig}
}`
      )
      await next.call('start')
    })
    test.afterAll(() => next.stop())

    test('Worker URL uses the override origin and construction succeeds', async ({ browser }) => {
      await openPage(browser, next, '/')
      const forcedPort = await next.get<string>('forcedPort')

      await browser.locator('#worker-ctor-url').waitFor({ timeout: 5_000 })
      await expect(async () => {
        const pageOrigin = await browser.locator('#page-origin').textContent()
        const url = await browser.locator('#worker-ctor-url').textContent()
        expect(pageOrigin).toBe(`http://localhost:${forcedPort}`)
        expect(url!.startsWith(pageOrigin!)).toBe(true)
        expect(url).not.toContain('127.0.0.1')
      }).toPass({ timeout: 3_000 })

      expect(await browser.locator('#worker-ctor-error').textContent()).toBe('(none)')

      const reply = browser.locator('#worker-reply')
      await reply.waitFor({ timeout: 5_000 })
      await expect(reply).toHaveText('pong: ping', { timeout: 3_000 })
    })
  })

  test.describe('with turbopackWorkerAssetPrefix: "" (literal empty prefix)', () => {
    const next = createNextApp({ source, setup: { skipStart: true, forcedPort: 'random' } })

    test.beforeAll(async () => {
      await next.start()
      const port = await next.get<string>('forcedPort')
      await next.patchFile(
        'next.config.js',
        `module.exports = {
  assetPrefix: 'http://127.0.0.1:${port}',
  experimental: {
    // Empty string is a literal empty prefix (only '/_next/' is
    // appended). It does NOT fall back to assetPrefix — only
    // 'undefined' does.
    turbopackWorkerAssetPrefix: '',
  },${corsHeadersConfig}
}`
      )
      await next.call('start')
    })
    test.afterAll(() => next.stop())

    test('Worker URL is a relative /_next/ URL (resolved same-origin)', async ({ browser }) => {
      await openPage(browser, next, '/')
      const forcedPort = await next.get<string>('forcedPort')

      await browser.locator('#worker-ctor-url').waitFor({ timeout: 5_000 })
      await expect(async () => {
        const pageOrigin = await browser.locator('#page-origin').textContent()
        const url = await browser.locator('#worker-ctor-url').textContent()
        expect(pageOrigin).toBe(`http://localhost:${forcedPort}`)
        // URL passed to `new Worker(...)` lives on the page's origin, not
        // assetPrefix. (Internally the runtime resolves the relative
        // `/_next/...` against `location.origin`.)
        expect(url!.startsWith(pageOrigin!)).toBe(true)
        expect(url).not.toContain('127.0.0.1')
      }).toPass({ timeout: 3_000 })

      expect(await browser.locator('#worker-ctor-error').textContent()).toBe('(none)')
    })

    test('executes the worker and receives a reply', async ({ browser }) => {
      await openPage(browser, next, '/')

      const reply = browser.locator('#worker-reply')
      await reply.waitFor({ timeout: 5_000 })
      await expect(reply).toHaveText('pong: ping', { timeout: 3_000 })
    })
  })
})
