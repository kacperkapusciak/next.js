// Ported from test/e2e/draft-mode/draft-mode.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import cookie from 'cookie'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

function getData(html: string) {
  const $ = cheerio.load(html)
  return {
    nextData: JSON.parse($('#__NEXT_DATA__').html()!),
    draft: $('#draft').text(),
    rand: $('#rand').text(),
    count: $('#count').text(),
  }
}

test.describe('Test Draft Mode', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/draft-mode/draft-mode.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (path: string) => (await fetch(next.url + path)).text()

  test.describe('development', { skip: forceGate('dev') }, () => {
    test('should start development application', async () => {
      const html = await render('/')
      expect(html).toBeTruthy()
    })

    test('should enable draft mode via dev API', async () => {
      const res = await fetch(next.url + '/api/enable')
      expect(res.status).toBe(200)

      const cookies = res.headers
        .get('set-cookie')!
        .split(',')
        .map((c) => cookie.parse(c))

      expect(cookies[0]).toBeTruthy()
      expect(cookies[0].__prerender_bypass).toBeTruthy()
    })

    test('should start the client-side browser', async ({ browser }) => {
      await openPage(browser, next, '/api/enable')
    })

    test('should fetch draft data on SSR', async ({ browser }) => {
      await openPage(browser, next, '/api/enable')
      await browser.goto(`${next.url}/`)
      await browser.locator('#draft').waitFor({ timeout: 10_000 })
      await expect(browser.locator('#draft')).toHaveText('true')
    })

    test('should fetch draft data on CST', async ({ browser }) => {
      await openPage(browser, next, '/api/enable')
      await browser.goto(`${next.url}/to-index`)
      await browser.locator('#to-index').waitFor({ timeout: 10_000 })
      await browser.evaluate('window.itdidnotrefresh = "yep"')
      await browser.locator('#to-index').click()
      await browser.locator('#draft').waitFor({ timeout: 10_000 })
      expect(await browser.evaluate('window.itdidnotrefresh')).toBe('yep')
      await expect(browser.locator('#draft')).toHaveText('true')
    })

    test('should disable draft mode', async ({ browser }) => {
      await openPage(browser, next, '/api/enable')
      await browser.goto(`${next.url}/api/disable`)
      await browser.goto(`${next.url}/`)
      await browser.locator('#draft').waitFor({ timeout: 10_000 })
      await expect(browser.locator('#draft')).toHaveText('false')
    })

    test('should return cookies to be expired after dev server reboot', async () => {
      const res = await fetch(next.url + '/', {
        headers: {
          Cookie: '__prerender_bypass=stale-value',
        },
      })
      expect(res.status).toBe(200)

      const body = await res.text()
      expect(body).not.toContain('"err"')
      expect(body).not.toContain('TypeError')
      expect(body).not.toContain('previewModeId')

      const setCookie = res.headers.get('set-cookie')
      expect(setCookie).toBeTruthy()
    })
  })

  test.describe('production', { skip: forceGate('start') }, () => {
    let cookieString: string
    let initialRand: string
    const getOpts = () => ({ headers: { Cookie: cookieString } })

    test('should start production application', async () => {
      const html = await render('/')
      expect(html).toBeTruthy()
    })

    test('should compile successfully', async () => {
      expect(await next.get<string>('cliOutput')).toMatch(/Compiled successfully/)
      expect(await next.get<string>('cliOutput')).not.toContain('Build error occurred')
    })

    test('should return prerendered page on first request', async () => {
      const html = await render('/')
      const { nextData, draft, rand } = getData(html)
      expect(nextData).toMatchObject({ isFallback: false })
      expect(draft).toBe('false')
      initialRand = rand
    })

    test('should return prerendered page on second request', async () => {
      const html = await render('/')
      const { nextData, draft, rand } = getData(html)
      expect(nextData).toMatchObject({ isFallback: false })
      expect(draft).toBe('false')
      expect(rand).toBe(initialRand)
    })

    test('should enable draft mode via API', async () => {
      const res = await fetch(next.url + '/api/enable')
      expect(res.status).toBe(200)

      const originalCookies = res.headers.get('set-cookie')!.split(',')
      const cookies = originalCookies.map((c) => cookie.parse(c))

      expect(cookies.length).toBe(1)
      expect(cookies[0]).toBeTruthy()
      expect(cookies[0]).toMatchObject({ Path: '/', SameSite: 'None' })
      expect(cookies[0]).toHaveProperty('__prerender_bypass')
      expect(cookies[0]).not.toHaveProperty('Max-Age')

      cookieString = cookie.serialize('__prerender_bypass', cookies[0].__prerender_bypass)
    })

    test('should return dynamic response when draft mode enabled', async () => {
      const res = await fetch(next.url + '/', getOpts())
      const html = await res.text()
      const { nextData, draft, rand } = getData(html)
      expect(nextData).toMatchObject({ isFallback: false })
      expect(draft).toBe('true')
      expect(rand).not.toBe(initialRand)
    })

    test('should not return fallback page on draft request', async () => {
      const res = await fetch(next.url + '/ssp', getOpts())
      const html = await res.text()

      const { nextData, draft } = getData(html)
      expect(res.headers.get('cache-control')).toBe(
        'private, no-cache, no-store, max-age=0, must-revalidate'
      )
      expect(nextData).toMatchObject({ isFallback: false })
      expect(draft).toBe('true')
    })

    test('should return correct caching headers for draft mode request', async () => {
      const url = `/_next/data/${encodeURI(await next.get<string>('buildId'))}/index.json`
      const res = await fetch(next.url + url, getOpts())
      const json = await res.json()

      expect(res.headers.get('cache-control')).toBe(
        'private, no-cache, no-store, max-age=0, must-revalidate'
      )
      expect(json).toMatchObject({
        pageProps: {
          draftMode: 'true',
        },
      })
    })

    test('should return cookies to be expired on disable request', async () => {
      const res = await fetch(next.url + '/api/disable', getOpts())
      expect(res.status).toBe(200)

      const cookies = res.headers
        .get('set-cookie')!
        .replace(/(=(?!Lax)\w{3}),/g, '$1')
        .split(',')
        .map((c) => cookie.parse(c))

      expect(cookies[0]).toBeTruthy()
      expect(cookies[0]).toMatchObject({
        Path: '/',
        SameSite: 'None',
        Expires: 'Thu 01 Jan 1970 00:00:00 GMT',
      })
      expect(cookies[0]).toHaveProperty('__prerender_bypass')
      expect(cookies[0]).not.toHaveProperty('Max-Age')
    })

    test('should pass undefined to API routes when not in draft mode', async () => {
      const res = await fetch(next.url + '/api/read')
      const json = await res.json()

      expect(json).toMatchObject({})
    })

    test('should pass draft mode to API routes', async () => {
      const res = await fetch(next.url + '/api/read', getOpts())
      const json = await res.json()

      expect(json).toMatchObject({
        draftMode: true,
      })
    })
  })
})
