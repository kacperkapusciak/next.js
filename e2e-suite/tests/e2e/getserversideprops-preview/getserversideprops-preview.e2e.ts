// Ported from test/e2e/getserversideprops-preview/getserversideprops-preview.test.ts
import qs from 'node:querystring'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import cookie from 'cookie'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

function getData(html: string) {
  const $ = cheerio.load(html)
  const nextData = $('#__NEXT_DATA__')
  const preEl = $('#props-pre')
  const routerData = JSON.parse($('#router').text())
  return {
    nextData: JSON.parse(nextData.html()!),
    pre: preEl.text(),
    routerData,
  }
}

test.describe('ServerSide Props Preview Mode', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/getserversideprops-preview/getserversideprops-preview.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (path: string) => (await fetch(next.url + path)).text()

  if (isNextStart) {
    test('should compile successfully', async () => {
      expect(await next.get<string>('cliOutput')).toMatch(/Compiled successfully/)
      expect(await next.get<string>('cliOutput')).not.toContain('Build error occurred')
    })

    test('should start production application', async () => {
      const res = await fetch(next.url + '/')
      expect(res.status).toBe(200)
    })
  }

  test('should return page on first request', async () => {
    const html = await render('/')
    const { nextData, pre, routerData } = getData(html)
    expect(nextData).toMatchObject({ isFallback: false })
    expect(nextData.isPreview).toBeUndefined()
    expect(pre).toBe('false and null')
    expect(routerData.isPreview).toBe(false)
  })

  test('should return page on second request', async () => {
    const html = await render('/')
    const { nextData, pre, routerData } = getData(html)
    expect(nextData).toMatchObject({ isFallback: false })
    expect(nextData.isPreview).toBeUndefined()
    expect(pre).toBe('false and null')
    expect(routerData.isPreview).toBe(false)
  })

  let previewCookieString: string
  test('should enable preview mode', async () => {
    const res = await fetch(next.url + '/api/preview?' + qs.stringify({ lets: 'goooo' }))
    expect(res.status).toBe(200)

    const originalCookies = res.headers.get('set-cookie')!.split(',')
    const cookies = originalCookies.map((rawCookie) => cookie.parse(rawCookie))

    if (isNextStart) {
      expect(originalCookies.every((c) => c.includes('; Secure;'))).toBe(true)
    }

    expect(cookies.length).toBe(2)
    if (isNextStart) {
      expect(cookies[0]).toMatchObject({ Path: '/', SameSite: 'None' })
    }
    expect(cookies[0]).toHaveProperty('__prerender_bypass')
    expect(cookies[0]).not.toHaveProperty('Max-Age')
    if (isNextStart) {
      expect(cookies[1]).toMatchObject({ Path: '/', SameSite: 'None' })
    }
    expect(cookies[1]).toHaveProperty('__next_preview_data')
    expect(cookies[1]).not.toHaveProperty('Max-Age')

    previewCookieString =
      cookie.serialize('__prerender_bypass', cookies[0].__prerender_bypass) +
      '; ' +
      cookie.serialize('__next_preview_data', cookies[1].__next_preview_data)
  })

  test('should not return fallback page on preview request', async () => {
    const res = await fetch(next.url + '/', {
      headers: { Cookie: previewCookieString },
    })
    const html = await res.text()

    const { nextData, pre, routerData } = getData(html)
    if (isNextStart) {
      expect(res.headers.get('cache-control')).toBe(
        'private, no-cache, no-store, max-age=0, must-revalidate'
      )
    }
    expect(nextData).toMatchObject({ isFallback: false, isPreview: true })
    expect(pre).toBe('true and {"lets":"goooo"}')
    expect(routerData.isPreview).toBe(true)
  })

  test('should return correct caching headers for data preview request', async () => {
    const res = await fetch(
      next.url + `/_next/data/${encodeURI(await next.get<string>('buildId'))}/index.json`,
      { headers: { Cookie: previewCookieString } }
    )
    const json = await res.json()

    if (isNextStart) {
      expect(res.headers.get('cache-control')).toBe(
        'private, no-cache, no-store, max-age=0, must-revalidate'
      )
    }
    expect(json).toMatchObject({
      pageProps: {
        preview: true,
        previewData: { lets: 'goooo' },
      },
    })
  })

  test('should return cookies to be expired on reset request', async () => {
    const res = await fetch(next.url + '/api/reset', {
      headers: { Cookie: previewCookieString },
    })
    expect(res.status).toBe(200)

    const cookies = res.headers
      .get('set-cookie')!
      .replace(/(=(?!Lax)\w{3}),/g, '$1')
      .split(',')
      .map((rawCookie) => cookie.parse(rawCookie))

    expect(cookies.length).toBe(2)
    if (isNextStart) {
      expect(cookies[0]).toMatchObject({
        Path: '/',
        SameSite: 'None',
        Expires: 'Thu 01 Jan 1970 00:00:00 GMT',
      })
    }
    expect(cookies[0]).toHaveProperty('__prerender_bypass')
    expect(cookies[0]).not.toHaveProperty('Max-Age')
    if (isNextStart) {
      expect(cookies[1]).toMatchObject({
        Path: '/',
        SameSite: 'None',
        Expires: 'Thu 01 Jan 1970 00:00:00 GMT',
      })
    }
    expect(cookies[1]).toHaveProperty('__next_preview_data')
    expect(cookies[1]).not.toHaveProperty('Max-Age')
  })

  test('should throw error when setting too large of preview data', async () => {
    const res = await fetch(next.url + '/api/preview?tooBig=true')
    expect(res.status).toBe(500)
    expect(await res.text()).toBe('too big')
  })

  test('should fetch preview data on SSR via browser', async ({ browser }) => {
    await openPage(browser, next, '/api/preview?' + qs.stringify({ client: 'mode' }))
    await browser.goto(next.url + '/')
    await browser.locator('#props-pre').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#props-pre')).toHaveText('true and {"client":"mode"}')
  })

  test('should fetch preview data on CST via browser', async ({ browser }) => {
    await openPage(browser, next, '/api/preview?' + qs.stringify({ client: 'mode' }))
    await browser.goto(next.url + '/to-index')
    await browser.locator('#to-index').waitFor({ timeout: 10_000 })
    await browser.evaluate('window.itdidnotrefresh = "hello"')
    await browser.locator('#to-index').click()
    await browser.locator('#props-pre').waitFor({ timeout: 10_000 })
    expect(await browser.evaluate('window.itdidnotrefresh')).toBe('hello')
    await expect(browser.locator('#props-pre')).toHaveText('true and {"client":"mode"}')
  })

  test('should fetch prerendered data after reset', async ({ browser }) => {
    await openPage(browser, next, '/api/preview?' + qs.stringify({ client: 'mode' }))
    await browser.goto(next.url + '/api/reset')
    await browser.goto(next.url + '/')
    await browser.locator('#props-pre').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#props-pre')).toHaveText('false and null')
  })

  if (isNextDev) {
    test('should start development application', async () => {
      const html = await render('/')
      expect(html).toBeTruthy()
    })

    test('should enable preview mode in dev', async () => {
      const res = await fetch(next.url + '/api/preview?' + qs.stringify({ lets: 'goooo' }))
      expect(res.status).toBe(200)

      const cookies = res.headers
        .get('set-cookie')!
        .split(',')
        .map((rawCookie) => cookie.parse(rawCookie))

      expect(cookies.length).toBe(2)
    })

    test('should return cookies to be expired after dev server reboot', async () => {
      const res = await fetch(next.url + '/', {
        headers: {
          Cookie: '__prerender_bypass=stale-value; __next_preview_data=stale-data',
        },
      })
      expect(res.status).toBe(200)

      const body = await res.text()
      expect(body).not.toContain('"err"')
      expect(body).not.toContain('TypeError')
      expect(body).not.toContain('previewModeId')

      const cookies = res.headers
        .get('set-cookie')!
        .replace(/(=(?!Lax)\w{3}),/g, '$1')
        .split(',')
        .map((rawCookie) => cookie.parse(rawCookie))

      expect(cookies.length).toBe(2)
    })

    test('should start the client-side browser', async ({ browser }) => {
      await openPage(browser, next, '/api/preview?' + qs.stringify({ client: 'mode' }))
      const url = await browser.url()
      expect(url).toContain('/api/preview')
    })
  }
})
