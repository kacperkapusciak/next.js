// Ported from test/e2e/custom-server/custom-server.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isNextDev, regExp } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'

async function readText(browser: Browser, selector: string, timeout = 5_000) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout })
  return (await element.textContent())!
}

const { fetchViaRawHttp, renderViaRawHTTP } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

const sharedDeps = { 'get-port': '5.1.1' }
const sharedNodeEnv = isNextDev ? 'development' : 'production'
const deprecatedWarning = (method: string) =>
  `The \`app.${method}()\` method is deprecated in custom servers.`

for (const { title, useHttps } of [
  { title: 'HTTP', useHttps: 'false' },
  { title: 'HTTPS', useHttps: 'true' },
]) {
  test.describe(`Custom Server ${title}`, () => {
    // The HTTPS server presents a self-signed certificate that the test process
    // does not trust.
    const tlsOpts = useHttps === 'true' ? { rejectUnauthorized: false } : undefined

    // These tests start a custom Next.js server (server.js),
    // which is not supported in deploy mode.
    test.describe('with dynamic assetPrefix', { skip: forceGate('!deploy') }, () => {
      const next = createNextApp({
        source: 'test/e2e/custom-server/custom-server.test.ts',
        setup: {
          startCommand: 'node server.js',
          serverReadyPattern: regExp(/- Local:/),
          env: { USE_HTTPS: useHttps, NODE_ENV: sharedNodeEnv },
          dependencies: sharedDeps,
          disableAutoSkewProtection: true,
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should render the custom 404 page for an unmatched request', async () => {
        const response = await fetchViaRawHttp(next.url, '/does-not-exist', tlsOpts)

        expect(response.status).toBe(404)
        expect(await response.text()).toContain('made it to 404')
      })

      test('should serve internal file from render', async () => {
        const html = await renderViaRawHTTP(next.url, '/static/hello.txt', tlsOpts)
        expect(html).toMatch(/hello world/)
      })

      test('should handle render with undefined query', async () => {
        const html = await renderViaRawHTTP(next.url, '/no-query', tlsOpts)
        expect(html).toMatch(/"query":/)
      })

      test('should set the assetPrefix dynamically', async () => {
        const normalUsage = await renderViaRawHTTP(next.url, '/asset', tlsOpts)
        expect(normalUsage).not.toMatch(/127\.0\.0\.1/)

        const dynamicUsage = await renderViaRawHTTP(next.url, '/asset?setAssetPrefix=1', tlsOpts)
        expect(dynamicUsage).toMatch(/127\.0\.0\.1/)
        await expect(async () => {
          expect(await next.get<string>('cliOutput')).toContain(deprecatedWarning('setAssetPrefix'))
        }).toPass({ timeout: 3_000 })
      })

      test('should handle null assetPrefix accordingly', async () => {
        const normalUsage = await renderViaRawHTTP(
          next.url,
          '/asset?setEmptyAssetPrefix=1',
          tlsOpts
        )
        expect(normalUsage).toMatch(/"\/_next/)
      })

      test('should set the assetPrefix to a given request', async () => {
        for (let lc = 0; lc < 10; lc++) {
          // Make requests sequential to avoid race condition with setAssetPrefix
          const normalUsage = await renderViaRawHTTP(next.url, '/asset', tlsOpts)
          const dynamicUsage = await renderViaRawHTTP(next.url, '/asset?setAssetPrefix=1', tlsOpts)

          expect(normalUsage).not.toMatch(/127\.0\.0\.1/)
          expect(dynamicUsage).toMatch(/127\.0\.0\.1/)
        }

        await expect(async () => {
          expect(
            (await next.get<string>('cliOutput')).split(deprecatedWarning('setAssetPrefix'))
              .length - 1
          ).toBe(1)
        }).toPass({ timeout: 3_000 })
      })

      test('should render nested index', async () => {
        const html = await renderViaRawHTTP(next.url, '/dashboard', tlsOpts)
        expect(html).toMatch(/made it to dashboard/)
        await expect(async () => {
          expect(await next.get<string>('cliOutput')).toContain(deprecatedWarning('render'))
        }).toPass({ timeout: 3_000 })
      })

      test('should warn once for repeated render calls', async () => {
        await renderViaRawHTTP(next.url, '/dashboard', tlsOpts)
        await renderViaRawHTTP(next.url, '/dashboard', tlsOpts)

        await expect(async () => {
          expect(
            (await next.get<string>('cliOutput')).split(deprecatedWarning('render')).length - 1
          ).toBe(1)
        }).toPass({ timeout: 3_000 })
      })

      test('should handle custom urls with requests handler', async () => {
        const html = await renderViaRawHTTP(next.url, '/custom-url-with-request-handler', tlsOpts)
        expect(html).toMatch(/made it to dashboard/)
      })

      test.skip('should contain customServer in NEXT_DATA', async () => {
        const html = await renderViaRawHTTP(next.url, '/', tlsOpts)
        const $ = cheerio.load(html)
        expect(JSON.parse($('#__NEXT_DATA__').text()).customServer).toBe(true)
      })

      test.each(['/', '/no-query'])('should handle compression for route %s', async (route) => {
        const response = await fetchViaRawHttp(next.url, route, {
          ...tlsOpts,
          headers: { 'accept-encoding': 'gzip' },
        })
        expect(response.headers.get('Content-Encoding')).toBe('gzip')
      })

      test('should read the expected url protocol in middleware', async () => {
        const path = '/middleware-augmented'
        const response = await fetchViaRawHttp(next.url, path, tlsOpts)
        const port = new URL(next.url).port
        expect(response.headers.get('x-original-url')).toBe(
          `${useHttps === 'true' ? 'https' : 'http'}://localhost:${port}${path}`
        )
      })
    })

    if (useHttps === 'false') {
      // These tests start a custom Next.js server (server.js),
      // which is not supported in deploy mode.
      test.describe(
        'HMR with custom server',
        { skip: forceGate('!deploy') || forceGate('dev') },
        () => {
          const next = createNextApp({
            source: 'test/e2e/custom-server/custom-server.test.ts',
            setup: {
              startCommand: 'node server.js',
              serverReadyPattern: regExp(/- Local:/),
              env: { USE_HTTPS: useHttps, NODE_ENV: sharedNodeEnv },
              dependencies: sharedDeps,
              disableAutoSkewProtection: true,
            },
          })
          test.beforeAll(() => next.start())
          test.afterAll(() => next.stop())

          test('Should support HMR when rendering with /index pathname', async ({ browser }) => {
            await openPage(browser, next, '/test-index-hmr', { recordLogs: true })
            const text = await readText(browser, '#go-asset')
            const logs = await browserLogs(browser)
            expect(text).toBe('Asset')

            expect(
              logs.some((log) =>
                log.message.includes('ReactDOM.hydrate is no longer supported in React 18')
              )
            ).toBe(false)

            const originalContent = await next.call<string>('readFile', 'pages/index.js')
            await next.patchFile('pages/index.js', originalContent.replace('Asset', 'Asset!!'))

            try {
              await browser.locator('#go-asset').waitFor({ timeout: 5_000 })
              await expect(browser.locator('#go-asset')).toHaveText(/Asset!!/, { timeout: 3_000 })
            } finally {
              await next.patchFile('pages/index.js', originalContent)
            }
          })
        }
      )
    }
  })
}
