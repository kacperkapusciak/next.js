// Ported from test/e2e/custom-routes-i18n/custom-routes-i18n.test.ts
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely mutates files in the isolated local fixture after setup.
test.describe('Custom routes i18n', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/custom-routes-i18n/custom-routes-i18n.test.ts',
    setup: { skipStart: true },
  })

  let server: http.Server

  test.beforeAll(async () => {
    await next.start()
    server = http.createServer((req, res) => {
      res.statusCode = 200
      res.end(
        `<p id='data'>${JSON.stringify({
          url: req.url,
        })}</p>`
      )
    })
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, () => resolve())
    })
    const externalPort = (server.address() as AddressInfo).port

    await next.patchFile('next.config.js', (content) =>
      content!.replace(/__EXTERNAL_PORT__/g, String(externalPort))
    )

    if (!isNextDev) {
      await next.call('build')
    }
    await next.call('start')
  })

  test.afterAll(async () => {
    server.close()
    await next.stop()
  })

  test('should respond to default locale redirects correctly', async () => {
    for (const [path, dest] of [
      ['/redirect-1', '/destination-1'],
      ['/en/redirect-1', '/destination-1'],
      ['/fr/redirect-1', '/fr/destination-1'],
      ['/nl-NL/redirect-2', '/destination-2'],
      ['/fr/redirect-2', false],
    ] as const) {
      const res = await fetch(next.url + path, {
        redirect: 'manual',
      })

      expect(res.status).toBe(dest ? 307 : 404)

      if (dest) {
        const text = await res.text()
        expect(text).toEqual(dest)
        if (dest.startsWith('/')) {
          const parsed = new URL(res.headers.get('location')!, res.url)
          expect(parsed.pathname).toBe(dest)
          expect(parsed.search).toBe('')
        } else {
          expect(res.headers.get('location')).toBe(dest)
        }
      }
    }
  })

  test('should rewrite index routes correctly', async () => {
    for (const path of ['/', '/fr', '/nl-NL']) {
      const res = await fetch(next.url + path, {
        redirect: 'manual',
      })
      expect(res.status).toBe(200)
      const $ = cheerio.load(await res.text())
      expect($('#links').text()).toBe('Links')
    }
  })

  test('should rewrite correctly', async () => {
    for (const [path, dest] of [
      ['/about', '/about'],
      ['/en/about', '/about'],
      ['/nl-NL/about', '/about'],
      ['/fr/about', '/fr/about'],
      ['/en/catch-all/hello', '/hello'],
      ['/catch-all/hello', '/hello'],
      ['/nl-NL/catch-all/hello', '/hello'],
      ['/fr/catch-all/hello', '/fr/hello'],
    ]) {
      const res = await fetch(next.url + path, {
        redirect: 'manual',
      })
      expect(res.status).toBe(200)
      const $ = cheerio.load(await res.text())
      expect(JSON.parse($('#data').text())).toEqual({
        url: dest,
      })
    }
  })

  async function proxiedUrl(browser: Browser) {
    const html = await browser.evaluate<string>('document.documentElement.innerHTML')
    return JSON.parse(cheerio.load(html)('#data').text()).url
  }

  test('should navigate on the client with rewrites correctly', async ({ browser }) => {
    for (const locale of ['', '/nl-NL', '/fr']) {
      await openPage(browser, next, `${locale}/links`)

      const expectedIndex = locale === '/fr' ? `fr` : ''

      await browser.locator('#to-about').click()

      await expect
        .poll(() => proxiedUrl(browser), { timeout: 3_000 })
        .toBe(`${expectedIndex ? '/fr' : ''}/about`)

      await browser.back()
      await browser.locator('#links').waitFor({ timeout: 10_000 })
      await browser.locator('#to-catch-all').click()

      await expect
        .poll(() => proxiedUrl(browser), { timeout: 3_000 })
        .toBe(`${expectedIndex ? '/fr' : ''}/hello`)

      await browser.back()
      await browser.locator('#links').waitFor({ timeout: 10_000 })

      await browser.evaluate('window.beforeNav = 1')

      await browser.locator('#to-index').click()

      await expect
        .poll(() => browser.evaluate('window.location.pathname'), { timeout: 3_000 })
        .toBe(locale || '/')
      expect(await browser.evaluate('window.beforeNav ?? null')).toBe(1)

      await browser.locator('#to-links').click()

      await expect
        .poll(() => browser.evaluate('window.location.pathname'), { timeout: 3_000 })
        .toBe(`${locale}/links`)
      expect(await browser.evaluate('window.beforeNav ?? null')).toBe(1)
    }
  })
})
