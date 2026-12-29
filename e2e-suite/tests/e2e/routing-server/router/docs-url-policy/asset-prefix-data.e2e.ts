// Ported from test/e2e/routing-server/router/docs-url-policy/asset-prefix-data.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../../support/gate.ts'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

// assetPrefix.mdx: SSR and SSG navigation data remains on the application
// domain even when JavaScript/CSS is loaded from a different CDN origin.
// Localhost and 127.0.0.1 model those distinct origins on a single listener.
test.describe(
  'documented Pages data origin with assetPrefix',
  { skip: forceGate('!deploy') },
  () => {
    const next = createNextApp({
      source: 'test/e2e/routing-server/router/docs-url-policy/asset-prefix-data.test.ts',
      setup: { skipStart: true, forcedPort: 'random' },
    })

    const getAssetOrigin = async () => `http://127.0.0.1:${await next.get<string>('forcedPort')}`

    test.beforeAll(async () => {
      await next.start()
      await next.patchFile(
        'next.config.js',
        `module.exports = {
      cacheComponents: false,
      assetPrefix: '${await getAssetOrigin()}',
      async headers() {
        return [{ source: '/:path*', headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' }
        ] }]
      }
    }`
      )
      await next.call('start')
    })
    test.afterAll(() => next.stop())

    test('loads emitted assets at the CDN origin while public files keep their ordinary path', async () => {
      const assetOrigin = await getAssetOrigin()
      expect(new URL(next.url).origin).not.toBe(assetOrigin)
      const $ = cheerio.load(await (await fetch(next.url + '/')).text())
      const scripts = $('script[src]')
        .toArray()
        .map((element) => $(element).attr('src')!)
        .filter((src) => src.includes('/_next/static/') && src.includes('/chunks/'))
      const styles = $('link[rel="stylesheet"][href]')
        .toArray()
        .map((element) => $(element).attr('href')!)
      expect(scripts.length).toBeGreaterThan(0)
      if (!next.isNextDev) expect(styles.length).toBeGreaterThan(0)
      for (const src of [...scripts, ...styles]) {
        const url = new URL(src)
        expect(url.origin).toBe(assetOrigin)
        const response = await fetch(url)
        expect(response.status).toBe(200)
        expect(response.headers.get('content-type')).toMatch(/javascript|text\/css/)
      }
      expect($('#public-link').attr('href')).toBe('/manual.txt')
      const response = await fetch(next.url + '/manual.txt')
      expect(response.status).toBe(200)
      expect(await response.text()).toContain('Public manual')
    })

    for (const [kind, marker] of [
      ['ssr', 'SSR destination'],
      ['ssg', 'SSG destination'],
    ]) {
      test(`keeps ${kind} client navigation data on the application origin`, async ({
        browser,
      }) => {
        const assetOrigin = await getAssetOrigin()
        expect(new URL(next.url).origin).not.toBe(assetOrigin)
        const requests: URL[] = []
        await openPage(browser, next, '/', {
          beforePageLoad(page) {
            page.on('request', (request) => {
              const url = new URL(request.url())
              if (url.pathname.startsWith('/_next/data/')) requests.push(url)
            })
          },
        })
        await browser.evaluate('window.__dataOriginMarker = "retained"')
        await browser.locator(`#${kind}-link`).click()
        const destination = browser.locator('#destination')
        await destination.waitFor({ timeout: 5_000 })
        await expect(async () => {
          expect(await destination.textContent()).toBe(marker)
          expect(new URL(await browser.url()).pathname).toBe(`/${kind}`)
        }).toPass({ timeout: 3_000 })
        expect(await browser.evaluate('window.__dataOriginMarker')).toBe('retained')
        expect(requests.length).toBeGreaterThan(0)
        const buildId = await next.get<string>('buildId')
        for (const url of requests) {
          expect(url.origin).toBe(new URL(next.url).origin)
          expect(url.origin).not.toBe(assetOrigin)
          expect(url.pathname).toBe(`/_next/data/${buildId}/${kind}.json`)
          expect(url.searchParams.get('tag')).toBe(kind === 'ssr' ? 'server' : 'static')
        }
        if (kind === 'ssr') {
          await expect(browser.locator('#resolved-url')).toHaveText('/ssr?tag=server')
        }
        await expect
          .poll(
            () =>
              browser.evaluate(
                'getComputedStyle(document.documentElement).getPropertyValue("--asset-prefix-contract").trim()'
              ),
            { timeout: 3_000 }
          )
          .toBe('loaded')
      })
    }
  }
)
