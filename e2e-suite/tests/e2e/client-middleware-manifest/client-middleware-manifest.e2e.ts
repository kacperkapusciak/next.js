// Ported from test/e2e/client-middleware-manifest/client-middleware-manifest.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const CLIENT_MIDDLEWARE_MANIFEST = '_clientMiddlewareManifest.js'

test.describe('client middleware manifest', () => {
  test.describe('without middleware', () => {
    const next = createNextApp({
      source: 'test/e2e/client-middleware-manifest/client-middleware-manifest.test.ts',
      setup: { files: fileRef('no-middleware') },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should not reference the client middleware manifest', async () => {
      const $ = cheerio.load(await (await fetch(next.url + '/')).text())
      const scripts = $('script[src]')
        .toArray()
        .map((el) => $(el).attr('src'))
        .filter((src) => src?.includes(CLIENT_MIDDLEWARE_MANIFEST))

      // Turbopack dev still references the file; the dev client loads the
      // matchers from `_devMiddlewareManifest.json` instead.
      expect(scripts).toHaveLength(next.isNextDev && next.isTurbopack ? 1 : 0)

      if (!next.isNextDev) {
        const buildId = JSON.parse($('#__NEXT_DATA__').text()).buildId
        const res = await fetch(`${next.url}/_next/static/${buildId}/${CLIENT_MIDDLEWARE_MANIFEST}`)
        expect(res.status).toBe(404)
      }
    })

    test('should navigate on the client', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.evaluate('window.beforeNav = 1')
      await browser.locator('#to-about').click()

      await browser.locator('#about').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#about')).toHaveText('about', { timeout: 3_000 })
      // A hard navigation would reset the window.
      expect(await browser.evaluate<number>('window.beforeNav')).toBe(1)
    })
  })

  test.describe('with proxy', () => {
    const next = createNextApp({
      source: 'test/e2e/client-middleware-manifest/client-middleware-manifest.test.ts',
      setup: { files: fileRef('with-proxy') },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should reference the client middleware manifest with Turbopack', async () => {
      const $ = cheerio.load(await (await fetch(next.url + '/')).text())
      const scripts = $('script[src]')
        .toArray()
        .map((el) => $(el).attr('src'))
        .filter((src) => src?.includes(CLIENT_MIDDLEWARE_MANIFEST))

      // webpack inlines the matchers into the client bundle instead.
      expect(scripts).toHaveLength(next.isTurbopack ? 1 : 0)

      if (!next.isNextDev && next.isTurbopack) {
        const res = await fetch(new URL(scripts[0]!, next.url))
        expect(res.status).toBe(200)
        expect(await res.text()).toContain('/rewrite-me')
      }
    })

    test('should apply the proxy rewrite on client navigation', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.evaluate('window.beforeNav = 1')
      await browser.locator('#to-rewrite-me').click()

      await browser.locator('#rewritten').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#rewritten')).toHaveText('rewritten', { timeout: 3_000 })
      expect(await browser.evaluate<string>('window.location.pathname')).toBe('/rewrite-me')
      // A hard navigation would reset the window.
      expect(await browser.evaluate<number>('window.beforeNav')).toBe(1)
    })
  })
})
