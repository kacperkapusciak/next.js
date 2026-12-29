// Ported from test/e2e/css-client-nav/css-client-nav.test.ts
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import httpProxy from 'http-proxy'
import { forceGate } from '../../../support/gate.ts'
import { livePage } from '../../../support/live-page.ts'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { computedCss } from '../../../support/page.ts'

// Deploy mode exclusion: This suite controls a local server or proxy process.
// Calls `next.build()` and uses an in-test proxy in front of the Next
// server; both rely on the local-process model and are not applicable to
// deploy mode.
test.describe('CSS Module client-side navigation', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/css-client-nav/css-client-nav.test.ts',
    setup: { skipStart: true },
  })

  let proxyServer: http.Server | undefined
  let proxyUrl: string
  let stallCss = false

  test.beforeAll(async () => {
    await next.start()
    if (!isNextDev) {
      await next.call('build')
    }
    await next.call('start')

    if (!isNextDev) {
      const proxy = httpProxy.createProxyServer({
        target: next.url,
      })

      const server = http.createServer(async (req, res) => {
        if (stallCss && req.url && new URL(req.url, next.url).pathname.endsWith('.css')) {
          console.log('stalling request for', req.url)
          await setTimeout(5 * 1000)
        }
        proxy.web(req, res)
      })
      proxyServer = server

      proxy.on('error', (err) => {
        console.warn('Failed to proxy', err)
      })

      await new Promise<void>((resolve) => {
        server.listen(0, () => resolve())
      })
      proxyUrl = `http://localhost:${(server.address() as AddressInfo).port}`
    }
  })

  test.beforeEach(() => {
    stallCss = false
  })

  test.afterAll(async () => {
    proxyServer?.close()
    await next.stop()
  })

  const openBrowser = (browser: Browser, url: string) =>
    isNextDev
      ? openPage(browser, next, url)
      : openPage(browser, next, url, { baseUrl: proxyUrl })

  // The old `waitForElementByCss` also waited for the page's load event.
  async function waitForElement(browser: Browser, selector: string) {
    await browser.locator(selector).waitFor({ timeout: 10_000 })
    await livePage().waitForLoadState()
  }

  test(
    'should time out and hard navigate for stalled CSS request',
    { skip: forceGate('start'), timeout: 20_000 },
    async ({ browser }) => {
      stallCss = true

      await openPage(browser, next, '/red', { baseUrl: proxyUrl })
      try {
        await browser.evaluate('window.beforeNav = "hello"')

        expect(await computedCss(browser, '#verify-red', 'color')).toBe('rgb(255, 0, 0)')
        expect(await browser.evaluate('window.beforeNav')).toBe('hello')

        // The router arms its timeout from `requestIdleCallback`. After
        // Playwright's mouse click, Chromium can starve that callback until the
        // stalled CSS resolves. A DOM click uses the same Link handler.
        await browser.evaluate(`document.querySelector('#link-blue').click() ?? null`)

        await waitForElement(browser, '#verify-blue')

        expect(await computedCss(browser, '#verify-blue', 'color')).toBe('rgb(0, 0, 255)')

        expect(await browser.evaluate('window.beforeNav ?? null')).toBeFalsy()
      } finally {
        stallCss = false
      }
    }
  )

  test('should be able to client-side navigate from red to blue', async ({ browser }) => {
    await openBrowser(browser, '/red')

    await browser.evaluate(`window.__did_not_ssr = 'make sure this is set'`)

    expect(await computedCss(browser, '#verify-red', 'color')).toBe('rgb(255, 0, 0)')

    await browser.locator('#link-blue').click()

    await waitForElement(browser, '#verify-blue')

    expect(await computedCss(browser, '#verify-blue', 'color')).toBe('rgb(0, 0, 255)')

    expect(await browser.evaluate('window.__did_not_ssr ?? null')).toBe('make sure this is set')
  })

  test('should be able to client-side navigate from blue to red', async ({ browser }) => {
    if (!isNextDev) {
      const content = await (await fetch(next.url + '/blue')).text()
      const $ = cheerio.load(content)

      const serverCssPreloads = $('link[rel="preload"][as="style"]')
      expect(serverCssPreloads.length).toBe(2)

      const serverCssPrefetches = $('link[rel="prefetch"][as="style"]')
      expect(serverCssPrefetches.length).toBe(0)
    }

    await openBrowser(browser, '/blue')

    await browser.evaluate(`window.__did_not_ssr = 'make sure this is set'`)

    expect(await computedCss(browser, '#verify-blue', 'color')).toBe('rgb(0, 0, 255)')

    await browser.locator('#link-red').click()

    await waitForElement(browser, '#verify-red')

    expect(await computedCss(browser, '#verify-red', 'color')).toBe('rgb(255, 0, 0)')

    expect(await browser.evaluate('window.__did_not_ssr ?? null')).toBe('make sure this is set')
  })

  test('should be able to client-side navigate from none to red', async ({ browser }) => {
    await openBrowser(browser, '/none')

    await browser.evaluate(`window.__did_not_ssr = 'make sure this is set'`)

    await browser.locator('#link-red').click()
    await waitForElement(browser, '#verify-red')

    expect(await computedCss(browser, '#verify-red', 'color')).toBe('rgb(255, 0, 0)')

    expect(await browser.evaluate('window.__did_not_ssr ?? null')).toBe('make sure this is set')
  })

  test('should be able to client-side navigate from none to blue', async ({ browser }) => {
    await openBrowser(browser, '/none')

    await browser.evaluate(`window.__did_not_ssr = 'make sure this is set'`)

    await browser.locator('#link-blue').click()
    await waitForElement(browser, '#verify-blue')

    expect(await computedCss(browser, '#verify-blue', 'color')).toBe('rgb(0, 0, 255)')

    expect(await browser.evaluate('window.__did_not_ssr ?? null')).toBe('make sure this is set')
  })
})
