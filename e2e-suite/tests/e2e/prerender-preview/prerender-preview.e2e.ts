// Ported from test/e2e/prerender-preview/prerender-preview.test.ts
import qs from 'node:querystring'
import cheerio from 'cheerio'
import cookie from 'cookie'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { readText } from '../element-reads.util.ts'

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

test.describe('Prerender Preview Mode', () => {
  const next = createNextApp({
    source: 'test/e2e/prerender-preview/prerender-preview.test.ts',
    setup: { dependencies: { cookie: '0.7.2' } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextStart) {
    test('should return prerendered page on first request', async () => {
      const html = await (await fetch(next.url + '/')).text()
      const { nextData, pre, routerData } = getData(html)
      expect(nextData).toMatchObject({ isFallback: false })
      expect(nextData.isPreview).toBeUndefined()
      expect(pre).toBe('false and null')
      expect(routerData.isPreview).toBe(false)
    })

    test('should return prerendered page on second request', async () => {
      const html = await (await fetch(next.url + '/')).text()
      const { nextData, pre, routerData } = getData(html)
      expect(nextData).toMatchObject({ isFallback: false })
      expect(nextData.isPreview).toBeUndefined()
      expect(pre).toBe('false and null')
      expect(routerData.isPreview).toBe(false)
    })
  }

  test('should throw error when setting too large of preview data', async () => {
    const res = await fetch(next.url + '/api/preview?tooBig=true')
    expect(res.status).toBe(500)
    expect(await res.text()).toBe(
      'Preview data is limited to 2KB currently, reduce how much data you are storing as preview data to continue'
    )
  })

  let previewCookieString: string
  test('should enable preview mode', async () => {
    const res = await fetch(next.url + '/api/preview?lets=goooo')
    expect(res.status).toBe(200)

    const originalCookies = res.headers.get('set-cookie')!.split(',')
    const cookies = originalCookies.map((cookieRaw) => cookie.parse(cookieRaw))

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

    const payload = JSON.parse(
      Buffer.from(cookies[1].__next_preview_data.split('.')[1], 'base64url').toString()
    )
    expect(payload).toHaveProperty('iat', expect.any(Number))
    expect(payload).not.toHaveProperty('exp')

    previewCookieString =
      cookie.serialize('__prerender_bypass', cookies[0].__prerender_bypass) +
      '; ' +
      cookie.serialize('__next_preview_data', cookies[1].__next_preview_data)
  })

  test('should expire cookies with a maxAge', async () => {
    const expiry = '60'
    const res = await fetch(next.url + `/api/preview?cookieMaxAge=${expiry}`)
    expect(res.status).toBe(200)

    const originalCookies = res.headers.get('set-cookie')!.split(',')
    const cookies = originalCookies.map((cookieRaw) => cookie.parse(cookieRaw))

    if (isNextStart) {
      expect(originalCookies.every((c) => c.includes('; Secure;'))).toBe(true)
    }

    expect(cookies.length).toBe(2)
    if (isNextStart) {
      expect(cookies[0]).toMatchObject({ Path: '/', SameSite: 'None' })
    }
    expect(cookies[0]).toHaveProperty('__prerender_bypass')
    expect(cookies[0]['Max-Age']).toBe(expiry)
    if (isNextStart) {
      expect(cookies[1]).toMatchObject({ Path: '/', SameSite: 'None' })
    }
    expect(cookies[1]).toHaveProperty('__next_preview_data')
    expect(cookies[1]['Max-Age']).toBe(expiry)

    const payload = JSON.parse(
      Buffer.from(cookies[1].__next_preview_data.split('.')[1], 'base64url').toString()
    )
    expect(payload.exp - payload.iat).toBe(Number(expiry))
  })

  test.each(['0', '-60'])('should reject preview data with maxAge %s', async (maxAge) => {
    const previewRes = await fetch(next.url + `/api/preview?cookieMaxAge=${maxAge}`)
    expect(previewRes.status).toBe(200)

    const cookies = previewRes.headers
      .get('set-cookie')!
      .split(',')
      .map((raw) => cookie.parse(raw))
    const previewCookie =
      cookie.serialize('__prerender_bypass', cookies[0].__prerender_bypass) +
      '; ' +
      cookie.serialize('__next_preview_data', cookies[1].__next_preview_data)
    const res = await fetch(next.url + '/api/read', {
      headers: { Cookie: previewCookie },
    })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ previewData: false })
  })

  test('should reject preview data with an invalid signature', async () => {
    const cookies = cookie.parse(previewCookieString)
    const token = cookies.__next_preview_data.split('.')
    token[2] = (token[2][0] === 'a' ? 'b' : 'a') + token[2].slice(1)
    const previewCookie =
      cookie.serialize('__prerender_bypass', cookies.__prerender_bypass) +
      '; ' +
      cookie.serialize('__next_preview_data', token.join('.'))
    const res = await fetch(next.url + '/api/read', {
      headers: { Cookie: previewCookie },
    })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ previewData: false })
  })

  test('should set custom path cookies', async () => {
    const path = '/path'
    const res = await fetch(next.url + `/api/preview?cookiePath=${path}`)
    expect(res.status).toBe(200)

    const originalCookies = res.headers.get('set-cookie')!.split(',')
    const cookies = originalCookies.map((cookieRaw) => cookie.parse(cookieRaw))

    if (isNextStart) {
      expect(originalCookies.every((c) => c.includes('; Secure;'))).toBe(true)
    }

    expect(cookies.length).toBe(2)
    if (isNextStart) {
      expect(cookies[0]).toMatchObject({ Path: path, SameSite: 'None' })
    }
    expect(cookies[0]).toHaveProperty('__prerender_bypass')
    expect(cookies[0]['Path']).toBe(path)
    if (isNextStart) {
      expect(cookies[1]).toMatchObject({ Path: path, SameSite: 'None' })
    }
    expect(cookies[1]).toHaveProperty('__next_preview_data')
    expect(cookies[1]['Path']).toBe(path)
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

  if (isNextStart) {
    test('should return correct caching headers for data preview request', async () => {
      const res = await fetch(
        next.url + `/_next/data/${encodeURI(await next.get<string>('buildId'))}/index.json`,
        {
          headers: { Cookie: previewCookieString },
        }
      )
      const json = await res.json()

      expect(res.headers.get('cache-control')).toBe(
        'private, no-cache, no-store, max-age=0, must-revalidate'
      )
      expect(json).toMatchObject({
        pageProps: {
          preview: true,
          previewData: { lets: 'goooo' },
        },
      })
    })
  }

  test('should return cookies to be expired on reset request', async () => {
    const res = await fetch(next.url + '/api/reset', {
      headers: { Cookie: previewCookieString },
    })
    expect(res.status).toBe(200)

    const cookies = res.headers
      .get('set-cookie')!
      .replace(/(=(?!Lax)\w{3}),/g, '$1')
      .split(',')
      .map((cookieRaw) => cookie.parse(cookieRaw))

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

  test('should return cookies to be expired on reset request with path specified', async () => {
    const res = await fetch(next.url + '/api/reset?cookiePath=/blog', {
      headers: { Cookie: previewCookieString },
    })
    expect(res.status).toBe(200)

    const cookies = res.headers
      .get('set-cookie')!
      .replace(/(=(?!Lax)\w{3}),/g, '$1')
      .split(',')
      .map((cookieRaw) => cookie.parse(cookieRaw))

    expect(cookies.length).toBe(2)
    if (isNextStart) {
      expect(cookies[0]).toMatchObject({
        Path: '/blog',
        SameSite: 'None',
        Expires: 'Thu 01 Jan 1970 00:00:00 GMT',
      })
    }
    expect(cookies[0]).toHaveProperty('__prerender_bypass')
    expect(cookies[0]).not.toHaveProperty('Max-Age')
    if (isNextStart) {
      expect(cookies[1]).toMatchObject({
        Path: '/blog',
        SameSite: 'None',
        Expires: 'Thu 01 Jan 1970 00:00:00 GMT',
      })
    }
    expect(cookies[1]).toHaveProperty('__next_preview_data')
    expect(cookies[1]).not.toHaveProperty('Max-Age')
  })

  test('should pass undefined to API routes when not in preview', async () => {
    const res = await fetch(next.url + '/api/read')
    const json = await res.json()
    expect(json).toMatchObject({})
  })

  test('should pass the preview data to API routes', async () => {
    const res = await fetch(next.url + '/api/read', {
      headers: { Cookie: previewCookieString },
    })
    const json = await res.json()

    expect(json).toMatchObject({
      preview: true,
      previewData: { lets: 'goooo' },
    })
  })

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

  if (isNextDev) {
    test('should start development application', async () => {
      const html = await (await fetch(next.url + '/')).text()
      expect(html).toBeTruthy()
    })

    test('should enable preview mode in dev', async () => {
      const res = await fetch(next.url + '/api/preview?' + qs.stringify({ lets: 'goooo' }))
      expect(res.status).toBe(200)

      const cookies = res.headers
        .get('set-cookie')!
        .split(',')
        .map((cookieRaw) => cookie.parse(cookieRaw))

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
        .map((cookieRaw) => cookie.parse(cookieRaw))

      expect(cookies.length).toBe(2)
    })

    test('should start the client-side browser', async ({ browser }) => {
      await openPage(browser, next, '/api/preview?' + qs.stringify({ client: 'mode' }))
      const url = await browser.url()
      expect(url).toContain('/api/preview')
    })

    test('should fetch preview data on SSR via browser', async ({ browser }) => {
      await openPage(browser, next, '/api/preview?' + qs.stringify({ client: 'mode' }))

      await openPage(browser, next, '/', { waitHydration: false })
      await browser.locator('#props-pre').waitFor({ timeout: 10_000 })
      expect(await readText(browser, '#props-pre')).toBe('true and {"client":"mode"}')
    })

    test('should fetch preview data on CST', async ({ browser }) => {
      await openPage(browser, next, '/api/preview?' + qs.stringify({ client: 'mode' }))

      await openPage(browser, next, '/to-index', { waitHydration: false })
      await browser.locator('#to-index').waitFor({ timeout: 10_000 })
      await browser.evaluate('window.itdidnotrefresh = "hello"')
      await browser.locator('#to-index').click()
      await browser.locator('#props-pre').waitFor({ timeout: 10_000 })
      expect(await browser.evaluate('window.itdidnotrefresh')).toBe('hello')
      expect(await readText(browser, '#props-pre')).toBe('true and {"client":"mode"}')
    })

    test('should fetch prerendered data', async ({ browser }) => {
      await openPage(browser, next, '/api/reset')

      await openPage(browser, next, '/', { waitHydration: false })
      await browser.locator('#props-pre').waitFor({ timeout: 10_000 })
      expect(await readText(browser, '#props-pre')).toBe('false and null')
    })

    test('should fetch live static props with preview active', async ({ browser }) => {
      await openPage(browser, next, '/api/preview?' + qs.stringify({ client: 'mode' }))

      await openPage(browser, next, '/', { waitHydration: false })
      await browser.locator('#ssg-random').waitFor({ timeout: 10_000 })
      const initialRandom = await readText(browser, '#ssg-random')

      await browser.locator('#reload-props').click()
      await browser.locator('#ssg-reloaded').waitFor({ timeout: 10_000 })

      expect(await readText(browser, '#ssg-random')).not.toBe(initialRandom)
    })
  }
})
