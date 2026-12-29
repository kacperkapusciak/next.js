// Ported from test/e2e/app-dir/next-image/next-image-proxy.test.ts
import fs from 'node:fs'
import https from 'node:https'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import httpProxy from 'http-proxy'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { findPort, fetchViaRawHttp } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

const certificates = path.resolve(
  import.meta.dirname,
  '../../../../../test/e2e/app-dir/next-image/certificates'
)

let proxyPort: number
let proxyServer: https.Server

// Deploy mode exclusion: This suite controls a local server or proxy process.
// This test is skipped when deployed because it relies on a proxy server
test.describe('next-image-proxy', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/next-image/next-image-proxy.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.beforeAll(async () => {
    proxyPort = await findPort()

    const ssl = {
      key: fs.readFileSync(path.join(certificates, 'localhost-key.pem'), 'utf8'),
      cert: fs.readFileSync(path.join(certificates, 'localhost.pem'), 'utf8'),
    }

    const proxy = httpProxy.createProxyServer({
      target: `http://localhost:${await next.get('appPort')}`,
      ssl,
      secure: false,
    })

    proxyServer = https.createServer(ssl, async (req, res) => {
      proxy.web(req, res)
    })

    proxy.on('error', (err) => {
      throw new Error('Failed to proxy: ' + err.message)
    })

    await new Promise<void>((resolve) => {
      proxyServer.listen(proxyPort, () => resolve())
    })
  })

  test('loads images without any errors', async ({ browser }) => {
    let failCount = 0
    let fulfilledCount = 0

    await openPage(browser, next, '/', {
      baseUrl: `https://localhost:${proxyPort}`,
      ignoreHTTPSErrors: true,
      beforePageLoad(page) {
        page.on('response', (response) => {
          const url = response.url()
          if (!url.includes('/_next/image')) return

          const status = response.status()

          console.log(`URL: ${url} Status: ${status}`)

          if (!response.ok()) {
            console.log(`Request failed: ${url}`)
            failCount++
          }

          fulfilledCount++
        })
      },
    })

    const appPage = browser.locator('#app-page')
    await appPage.waitFor({ timeout: 5_000 })
    const local = await appPage.getAttribute('src')
    expect(normalizeURL(local!)).toEqual(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=90${await next.call('getAssetQuery', true)}`
    )

    const remoteAppPage = browser.locator('#remote-app-page')
    await remoteAppPage.waitFor({ timeout: 5_000 })
    const remote = await remoteAppPage.getAttribute('src')
    expect(remote).toEqual(
      `/_next/image?url=https%3A%2F%2Fimage-optimization-test.vercel.app%2Ftest.jpg&w=640&q=90`
    )

    await expect(async () => {
      expect(fulfilledCount).toBe(4)
      expect(failCount).toBe(0)
    }).toPass({ timeout: 3_000 })
  })

  test('should work with connection upgrade by removing it via filterReqHeaders()', async () => {
    const $ = cheerio.load(await (await fetch(next.url + '/')).text())
    const url1 = $('#app-page').attr('src')
    // Global fetch refuses to send a `Connection: upgrade` header, so this
    // uses a raw HTTP request.
    const opts = { headers: { connection: 'upgrade' } }
    const appPort = await next.get<string>('appPort')
    const rawPath = (src: string) => {
      const u = new URL(src, next.url)
      return u.pathname + u.search
    }
    const res1 = await fetchViaRawHttp(appPort, rawPath(url1!), opts)
    expect(res1.status).toBe(200)
    const url2 = $('#remote-app-page').attr('src')
    const res2 = await fetchViaRawHttp(appPort, rawPath(url2!), opts)
    expect(res2.status).toBe(200)
  })

  test.afterAll(() => {
    proxyServer.close()
  })
})

function normalizeURL(text: string) {
  return text
    .replace(/test\.[0-9a-z_-]{4,}\.(png|jpe?g)/g, 'test.HASH.$1')
    .replace(/_next%2Fstatic%2Fimmutable%2F/g, '_next%2Fstatic%2F')
}
