// Ported from test/e2e/preview-fallback/preview-fallback.test.ts
// Sandbox: fresh
import fs from 'node:fs'
import { join } from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import cookie from 'cookie'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const readProps = async (browser: Browser) =>
  JSON.parse((await browser.locator('#props').textContent())!)

test.describe('Preview mode with fallback pages', () => {
  const next = createNextApp({
    source: 'test/e2e/preview-fallback/preview-fallback.test.ts',
    setup: { dependencies: { cookie: '0.7.2' } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (path: string) => (await fetch(next.url + path)).text()

  let previewCookie = ''

  // next start may serve an immutable build-time SSG page straight from the
  // build output without promoting it into the scoped route cache, so read the
  // scoped entry when it exists and fall back to the build-time file.
  async function readCachedPageHtml(pathname: string, sourceRoute: string) {
    const scopedPath = join(
      next.testDir,
      await next.call<string>('getPrerenderFilePath', pathname, '.html', {
        router: 'pages',
        route: { kind: 'PAGES', sourceRoute },
      })
    )
    if (fs.existsSync(scopedPath)) {
      return fs.readFileSync(scopedPath, 'utf8')
    }
    return fs.readFileSync(
      join(
        next.testDir,
        await next.call<string>('getPrerenderFilePath', pathname, '.html', { router: 'pages' })
      ),
      'utf8'
    )
  }

  async function getDraftModeCookie() {
    const response = await fetch(next.url + '/api/enable-draft')
    expect(response.status).toBe(200)
    const setCookie = response.headers.get('set-cookie')
    expect(setCookie).toBeTruthy()
    const cookies = setCookie!.split(',').map((value) => cookie.parse(value))
    const bypass = cookies.find((value) => value.__prerender_bypass)?.__prerender_bypass
    expect(Boolean(bypass)).toBe(true)
    expect(cookies.some((value) => value.__next_preview_data)).toBe(false)
    return cookie.serialize('__prerender_bypass', bypass!)
  }

  test('should get preview cookie correctly', async () => {
    const res = await fetch(next.url + '/api/enable')
    previewCookie = ''

    expect(res.headers.get('set-cookie')).toMatch(/(__prerender_bypass|__next_preview_data)/)

    res.headers
      .get('set-cookie')!
      .split(',')
      .forEach((c) => {
        const cookies = cookie.parse(c)
        const isBypass = cookies.__prerender_bypass

        if (isBypass || cookies.__next_preview_data) {
          if (previewCookie) previewCookie += '; '

          previewCookie += `${
            isBypass ? '__prerender_bypass' : '__next_preview_data'
          }=${cookies[isBypass ? '__prerender_bypass' : '__next_preview_data']}`
        }
      })
  })

  test('should not write preview index SSG page to cache', async () => {
    const html = await render('/')
    const props = JSON.parse(cheerio.load(html)('#props').text())

    expect(props).toEqual({
      preview: false,
      previewData: null,
    })

    const res = await fetch(next.url + '/', {
      headers: {
        cookie: previewCookie,
      },
    })

    const previewHtml = await res.text()
    const previewProps = JSON.parse(cheerio.load(previewHtml)('#props').text())
    expect(previewProps).toEqual({
      preview: true,
      previewData: {},
    })

    if (!isNextDev) {
      const fsHtml = fs.readFileSync(
        join(next.testDir, '.next', 'server', 'pages', 'index.html'),
        'utf8'
      )
      const fsProps = JSON.parse(cheerio.load(fsHtml)('#props').text())
      expect(fsProps).toEqual({
        preview: false,
        previewData: null,
      })
    }

    const html2 = await render('/')
    const props2 = JSON.parse(cheerio.load(html2)('#props').text())

    expect(props2).toEqual({
      preview: false,
      previewData: null,
    })
  })

  test('should not write preview dynamic prerendered SSG page to cache no fallback', async () => {
    const html = await render('/no-fallback/first')
    const props = JSON.parse(cheerio.load(html)('#props').text())

    expect(props).toEqual({
      preview: false,
      previewData: null,
      params: { post: 'first' },
    })

    const res = await fetch(next.url + '/no-fallback/first', {
      headers: {
        cookie: previewCookie,
      },
    })

    const previewHtml = await res.text()
    const previewProps = JSON.parse(cheerio.load(previewHtml)('#props').text())
    expect(previewProps).toEqual({
      preview: true,
      previewData: {},
      params: { post: 'first' },
    })

    if (!isNextDev) {
      const fsHtml = await readCachedPageHtml('/no-fallback/first', '/no-fallback/[post]')
      const fsProps = JSON.parse(cheerio.load(fsHtml)('#props').text())
      expect(fsProps).toEqual({
        preview: false,
        previewData: null,
        params: { post: 'first' },
      })
    }

    const html2 = await render('/no-fallback/first')
    const props2 = JSON.parse(cheerio.load(html2)('#props').text())

    expect(props2).toEqual({
      preview: false,
      previewData: null,
      params: { post: 'first' },
    })
  })

  test('should not write preview dynamic SSG page to cache no fallback', async () => {
    const res1 = await fetch(next.url + '/no-fallback/second')
    expect(res1.status).toBe(404)

    const res = await fetch(next.url + '/no-fallback/second', {
      headers: {
        cookie: previewCookie,
      },
    })

    const previewHtml = await res.text()
    const previewProps = JSON.parse(cheerio.load(previewHtml)('#props').text())
    expect(previewProps).toEqual({
      preview: true,
      previewData: {},
      params: { post: 'second' },
    })

    if (!isNextDev) {
      expect(
        fs.existsSync(
          join(
            next.testDir,
            await next.call<string>('getPrerenderFilePath', '/no-fallback/second', '.html', {
              router: 'pages',
              route: {
                kind: 'PAGES',
                sourceRoute: '/no-fallback/[post]',
              },
            })
          )
        )
      ).toBe(false)
    }

    const res2 = await fetch(next.url + '/no-fallback/second')
    expect(res2.status).toBe(404)
  })

  test('should not write preview dynamic prerendered SSG page to cache with fallback', async () => {
    const html = await render('/fallback/first')
    const props = JSON.parse(cheerio.load(html)('#props').text())

    expect(props).toEqual({
      preview: false,
      previewData: null,
      params: { post: 'first' },
    })

    const res = await fetch(next.url + '/fallback/first', {
      headers: {
        cookie: previewCookie,
      },
    })

    const previewHtml = await res.text()
    const previewProps = JSON.parse(cheerio.load(previewHtml)('#props').text())
    expect(previewProps).toEqual({
      preview: true,
      previewData: {},
      params: { post: 'first' },
    })

    if (!isNextDev) {
      const fsHtml = await readCachedPageHtml('/fallback/first', '/fallback/[post]')
      const fsProps = JSON.parse(cheerio.load(fsHtml)('#props').text())
      expect(fsProps).toEqual({
        preview: false,
        previewData: null,
        params: { post: 'first' },
      })
    }

    const html2 = await render('/fallback/first')
    const props2 = JSON.parse(cheerio.load(html2)('#props').text())

    expect(props2).toEqual({
      preview: false,
      previewData: null,
      params: { post: 'first' },
    })
  })

  test('should not write preview dynamic non-prerendered SSG page to cache with fallback', async ({
    browser,
  }) => {
    await openPage(browser, next, '/fallback/second')

    await browser.locator('#props').waitFor({ timeout: 5_000 })
    await expect(async () => {
      expect((await readProps(browser)).params).toBeTruthy()
    }).toPass({ timeout: 3_000 })

    const props = await readProps(browser)

    expect(props).toEqual({
      preview: false,
      previewData: null,
      params: { post: 'second' },
    })

    const res = await fetch(next.url + '/fallback/second', {
      headers: {
        cookie: previewCookie,
      },
    })

    const previewHtml = await res.text()
    const previewProps = JSON.parse(cheerio.load(previewHtml)('#props').text())
    expect(previewProps).toEqual({
      preview: true,
      previewData: {},
      params: { post: 'second' },
    })

    if (!isNextDev) {
      const fsHtml = fs.readFileSync(
        join(
          next.testDir,
          await next.call<string>('getPrerenderFilePath', '/fallback/second', '.html', {
            router: 'pages',
            route: { kind: 'PAGES', sourceRoute: '/fallback/[post]' },
          })
        ),
        'utf8'
      )
      const fsProps = JSON.parse(cheerio.load(fsHtml)('#props').text())
      expect(fsProps).toEqual({
        preview: false,
        previewData: null,
        params: { post: 'second' },
      })
    }

    await openPage(browser, next, '/fallback/second')

    await browser.locator('#props').waitFor({ timeout: 5_000 })
    await expect(async () => {
      expect((await readProps(browser)).params).toBeTruthy()
    }).toPass({ timeout: 3_000 })

    const props2 = await readProps(browser)

    expect(props2).toEqual({
      preview: false,
      previewData: null,
      params: { post: 'second' },
    })
  })

  test(
    'should preview an unlisted fallback: false page in Draft Mode',
    { skip: forceGate('!deploy || adapter') },
    async () => {
      const pathname = '/no-fallback/draft-only'
      expect((await fetch(next.url + pathname)).status).toBe(404)

      const response = await fetch(next.url + pathname, {
        headers: { cookie: await getDraftModeCookie() },
      })
      const props = JSON.parse(
        cheerio
          .load(await response.text())('#props')
          .text()
      )
      expect(props).toEqual({
        preview: true,
        previewData: {},
        params: { post: 'draft-only' },
      })
      expect((await fetch(next.url + pathname)).status).toBe(404)
    }
  )

  test(
    'should preview an unlisted data request in Draft Mode',
    { skip: forceGate('!deploy || adapter') },
    async () => {
      const knownHtml = await render('/no-fallback/first')
      const buildId = JSON.parse(cheerio.load(knownHtml)('#__NEXT_DATA__').text()).buildId
      const pathname = '/_next/data/' + buildId + '/no-fallback/draft-only.json'
      expect((await fetch(next.url + pathname)).status).toBe(404)

      const response = await fetch(next.url + pathname, {
        headers: { cookie: await getDraftModeCookie() },
      })
      expect((await response.json()).pageProps).toEqual({
        preview: true,
        previewData: {},
        params: { post: 'draft-only' },
      })
      expect((await fetch(next.url + pathname)).status).toBe(404)
    }
  )

  test(
    'should reject invalid preview data on an unlisted fallback: false path',
    { skip: forceGate('!deploy || adapter') },
    async () => {
      const headers = {
        cookie: (await getDraftModeCookie()) + '; __next_preview_data=invalid',
      }
      const response = await fetch(next.url + '/no-fallback/draft-only', { headers })
      expect(response.status).toBe(404)
      expect(
        cheerio
          .load(await response.text())('#props')
          .text()
      ).toBe('')

      const knownHtml = await render('/no-fallback/first')
      const buildId = JSON.parse(cheerio.load(knownHtml)('#__NEXT_DATA__').text()).buildId
      const dataPath = '/_next/data/' + buildId + '/no-fallback/draft-only.json'
      const dataResponse = await fetch(next.url + dataPath, { headers })
      expect(dataResponse.status).toBe(404)
    }
  )

  test(
    'should not replace a prerendered page when previewing it in Draft Mode',
    { skip: forceGate('!deploy || adapter') },
    async () => {
      const pathname = '/no-fallback/first'
      const beforeHtml = await render(pathname)
      const beforeProps = JSON.parse(cheerio.load(beforeHtml)('#props').text())
      expect(beforeProps.preview).toBe(false)

      const response = await fetch(next.url + pathname, {
        headers: { cookie: await getDraftModeCookie() },
      })
      const draftProps = JSON.parse(
        cheerio
          .load(await response.text())('#props')
          .text()
      )
      expect(draftProps).toEqual({
        preview: true,
        previewData: {},
        params: { post: 'first' },
      })

      const afterHtml = await render(pathname)
      expect(JSON.parse(cheerio.load(afterHtml)('#props').text())).toEqual(beforeProps)
    }
  )
})
