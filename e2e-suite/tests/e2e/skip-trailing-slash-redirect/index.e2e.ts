// Ported from test/e2e/skip-trailing-slash-redirect/index.test.ts
import { once } from 'node:events'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import {
  NEXT_HMR_REFRESH_HEADER,
  NEXT_ROUTER_PREFETCH_HEADER,
  NEXT_ROUTER_SEGMENT_PREFETCH_HEADER,
  NEXT_ROUTER_STATE_TREE_HEADER,
  NEXT_RSC_UNION_QUERY,
  RSC_HEADER,
} from 'next/dist/client/components/app-router-headers.js'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

// TODO(deploy-test-completion): Remove this suite from the deploy manifest.
// It was excluded as a known deploy failure without a documented root cause.
test.describe('skip-trailing-slash-redirect', () => {
  const env: Record<string, string> = {}
  const next = createNextApp({
    source: 'test/e2e/skip-trailing-slash-redirect/index.test.ts',
    setup: { files: fileRef('app'), dependencies: {}, env, skipStart: !isNextDeploy },
  })

  if (isNextDeploy) {
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())
  } else {
    let externalServer: Server | undefined
    test.beforeAll(async () => {
      externalServer = createServer((_req, res) => {
        res.setHeader('Connection', 'close')
        res.writeHead(200, { 'content-type': 'text/html' })
        res.end('<!doctype html><html><body><h1>Example Domain</h1></body></html>')
      })
      await once(externalServer.listen(0, '127.0.0.1'), 'listening')
      const { port } = externalServer.address() as AddressInfo
      env.TEST_EXTERNAL_ORIGIN = `http://127.0.0.1:${port}`
      await next.start()
      await next.call('start')
    })
    test.afterAll(async () => {
      await next.stop()
      if (!externalServer) {
        return
      }
      const closing = externalServer
      externalServer = undefined
      await new Promise<void>((resolve, reject) =>
        closing.close((err) => (err ? reject(err) : resolve()))
      )
    })
  }

  // the tests below are run in both pages and app dir to ensure the behavior is the same
  // the other cases aren't added to this block since they are either testing pages-specific behavior
  // or aren't specific to either router implementation
  function runSharedTests(basePath: string) {
    test('should not apply trailing slash redirect (with slash)', async () => {
      const res = await fetch(next.url + `${basePath}another/`, {
        redirect: 'manual',
      })
      expect(res.status).toBe(200)
      expect(await res.text()).toContain('another page')
    })

    test('should not apply trailing slash redirect (without slash)', async () => {
      const res = await fetch(next.url + `${basePath}another`, {
        redirect: 'manual',
      })
      expect(res.status).toBe(200)
      expect(await res.text()).toContain('another page')
    })

    test('should preserve original trailing slashes to links on client', async ({ browser }) => {
      await openPage(browser, next, basePath)
      await browser.evaluate('window.beforeNav = 1')

      expect(
        new URL((await browser.locator('#to-another').getAttribute('href'))!, 'http://n').pathname
      ).toBe(`${basePath}another`)

      expect(
        new URL((await browser.locator('#to-another-with-slash').getAttribute('href'))!, 'http://n')
          .pathname
      ).toBe(`${basePath}another/`)

      await browser.locator('#to-another').click()
      await browser.locator('#another').waitFor({ timeout: 10_000 })

      expect(await browser.evaluate<string>('window.location.pathname')).toBe(`${basePath}another`)

      await browser.back()
      await browser.locator('#to-another').waitFor({ timeout: 10_000 })

      expect(
        new URL((await browser.locator('#to-another-with-slash').getAttribute('href'))!, 'http://n')
          .pathname
      ).toBe(`${basePath}another/`)

      await browser.locator('#to-another-with-slash').click()
      await browser.locator('#another').waitFor({ timeout: 10_000 })

      expect(await browser.evaluate<string>('window.location.pathname')).toBe(`${basePath}another/`)

      await browser.back()
      await browser.locator('#to-another').waitFor({ timeout: 10_000 })
      expect(await browser.evaluate<number>('window.beforeNav')).toBe(1)
    })

    test('should respond to index correctly', async () => {
      const res = await fetch(next.url + basePath, {
        redirect: 'manual',
      })
      expect(res.status).toBe(200)
      expect(await res.text()).toContain('index page')
    })

    test('should respond to dynamic route correctly', async () => {
      const res = await fetch(next.url + `${basePath}blog/first`, {
        redirect: 'manual',
      })
      expect(res.status).toBe(200)
      expect(await res.text()).toContain('blog page')
    })

    test('should navigate client side correctly', async ({ browser }) => {
      await openPage(browser, next, basePath)

      expect(await browser.evaluate<string>('location.pathname')).toBe(basePath)

      await browser.locator('#to-another').click()
      await browser.locator('#another').waitFor({ timeout: 10_000 })

      expect(await browser.evaluate<string>('location.pathname')).toBe(`${basePath}another`)
      await browser.back()
      await browser.locator('#index').waitFor({ timeout: 10_000 })

      expect(await browser.evaluate<string>('location.pathname')).toBe(basePath)

      await browser.locator('#to-blog-first').click()
      await browser.locator('#blog').waitFor({ timeout: 10_000 })

      expect(await browser.evaluate<string>('location.pathname')).toBe(`${basePath}blog/first`)
    })
  }

  test('should parse locale info for data request correctly', async () => {
    const pathname = `/_next/data/${await next.get('buildId')}/ja-jp/locale-test.json`
    const res = await fetch(next.url + pathname)

    expect(await res.json()).toEqual({
      locale: 'ja-jp',
      pathname,
    })
  })

  test.each(['EN', 'JA-JP'])('should be able to redirect locale casing %s', async (locale) => {
    const res = await fetch(next.url + `/${locale}`, { redirect: 'manual' })
    expect(res.status).toBe(307)
    expect(new URL(res.headers.get('location')!, 'http://n').pathname).toBe(
      `/${locale.toLowerCase()}`
    )
  })

  test.each([
    { pathname: '/chained-rewrite-ssg' },
    { pathname: '/chained-rewrite-static' },
    { pathname: '/chained-rewrite-ssr' },
    { pathname: '/docs/first' },
    { pathname: '/docs-auto-static/first' },
    { pathname: '/docs-ssr/first' },
  ])('should handle external rewrite correctly $pathname', async ({ pathname }, { browser }) => {
    const res = await fetch(next.url + pathname, {
      redirect: 'manual',
    })
    expect(res.status).toBe(200)

    const html = await res.text()
    const $ = cheerio.load(html)

    if (!pathname.includes('static')) {
      expect(JSON.parse($('#props').text()).params).toEqual({
        slug: 'first',
      })
      expect(JSON.parse($('#query').text())).toEqual({
        slug: 'first',
      })
    }

    await openPage(browser, next, '/docs', { waitHydration: false })
    await expect
      .poll(() => browser.evaluate<string>('next.router.isReady ? "yes": "no"'), {
        timeout: 30_000,
      })
      .toBe('yes')
    await expect(browser.locator('#mounted')).toHaveText('yes', { timeout: 30_000 })
    await browser.evaluate('window.beforeNav = 1')

    await browser.locator(`#${pathname.replace(/\//g, '')}`).click()
    await expect(async () => {
      const query = JSON.parse((await browser.locator('#query').textContent())!)
      expect(query).toEqual({ slug: 'first' })
    }).toPass({ timeout: 30_000 })

    expect(await browser.evaluate<number>('window.beforeNav')).toBe(1)
  })

  test('should allow rewriting invalid buildId correctly', async () => {
    const res = await fetch(next.url + '/_next/data/missing-id/hello.json', {
      headers: {
        'x-nextjs-data': '1',
      },
    })
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('Example Domain')

    if (!isNextDeploy) {
      await expect
        .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
        .toContain('missing-id rewrite')
      expect(await next.get<string>('cliOutput')).toContain('/_next/data/missing-id/hello.json')
    }
  })

  test('should provide original _next/data URL with skipProxyUrlNormalize', async () => {
    const res = await fetch(next.url + `/_next/data/${await next.get('buildId')}/valid.json`, {
      headers: {
        'x-nextjs-data': '1',
      },
    })
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('Example Domain')
  })

  test('should receive _rsc query and all RSC headers in middleware request', async () => {
    const rscQuery = 'cache-buster'
    const rscHeaders = {
      [RSC_HEADER]: '1',
      [NEXT_ROUTER_STATE_TREE_HEADER]: 'test-tree',
      [NEXT_ROUTER_PREFETCH_HEADER]: '1',
      [NEXT_ROUTER_SEGMENT_PREFETCH_HEADER]: '/_tree',
      [NEXT_HMR_REFRESH_HEADER]: '1',
      'x-nextjs-data': '1',
    }
    const res = await fetch(next.url + `/rsc-valid?${NEXT_RSC_UNION_QUERY}=${rscQuery}`, {
      headers: rscHeaders,
    })
    expect(res.status).toBe(200)

    expect(await res.json()).toEqual({
      pathname: `/rsc-valid`,
      rscQuery,
      rscHeaders: {
        rsc: rscHeaders[RSC_HEADER],
        nextRouterStateTree: rscHeaders[NEXT_ROUTER_STATE_TREE_HEADER],
        nextRouterPrefetch: rscHeaders[NEXT_ROUTER_PREFETCH_HEADER],
        nextRouterSegmentPrefetch: rscHeaders[NEXT_ROUTER_SEGMENT_PREFETCH_HEADER],
        nextHmrRefresh: rscHeaders[NEXT_HMR_REFRESH_HEADER],
      },
    })
  })

  test('should allow response body from middleware with flag', async () => {
    const res = await fetch(next.url + '/middleware-response-body')
    expect(res.status).toBe(200)
    expect(res.headers.get('x-from-middleware')).toBe('true')
    expect(await res.text()).toBe('hello from middleware')
  })

  test('should merge cookies from middleware and API routes correctly', async () => {
    const res = await fetch(next.url + '/api/test-cookie', {
      redirect: 'manual',
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('set-cookie')).toEqual('from-middleware=1; Path=/, hello=From API')
  })

  test('should merge cookies from middleware and edge API routes correctly', async () => {
    const res = await fetch(next.url + '/api/test-cookie-edge', {
      redirect: 'manual',
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('set-cookie')).toEqual(
      'from-middleware=1; Path=/, hello=From%20API; Path=/'
    )
  })

  if (!isNextDev && !isNextDeploy) {
    test('should not have trailing slash redirects in manifest', async () => {
      const routesManifest = JSON.parse(
        await next.call<string>('readFile', '.next/routes-manifest.json')
      )

      expect(
        routesManifest.redirects.some((redirect: { statusCode: number; destination: string }) => {
          return (
            redirect.statusCode === 308 &&
            (redirect.destination === '/:path+' || redirect.destination === '/:path+/')
          )
        })
      ).toBe(false)
    })
  }

  test('should correct skip URL normalizing in middleware', async () => {
    let res = await fetch(
      next.url + `/_next/data/${await next.get('buildId')}/middleware-rewrite-with-slash.json`,
      { redirect: 'manual', headers: { 'x-nextjs-data': '1' } }
    )
    expect(res.headers.get('x-nextjs-rewrite')!.endsWith('/another/')).toBe(true)

    res = await fetch(
      next.url + `/_next/data/${await next.get('buildId')}/middleware-rewrite-without-slash.json`,
      { redirect: 'manual', headers: { 'x-nextjs-data': '1' } }
    )
    expect(res.headers.get('x-nextjs-rewrite')!.endsWith('/another')).toBe(true)

    res = await fetch(next.url + '/middleware-redirect-external-with', { redirect: 'manual' })
    expect(res.status).toBe(307)
    expect(res.headers.get('Location')).toBe('https://example.vercel.sh/somewhere/')

    res = await fetch(next.url + '/middleware-redirect-external-without', { redirect: 'manual' })
    expect(res.status).toBe(307)
    expect(res.headers.get('Location')).toBe('https://example.vercel.sh/somewhere')
  })

  test('should apply config redirect correctly', async () => {
    const res = await fetch(next.url + '/redirect-me', {
      redirect: 'manual',
    })
    expect(res.status).toBe(307)
    expect(new URL(res.headers.get('location')!, 'http://n').pathname).toBe('/another')
  })

  test('should apply config rewrites correctly', async () => {
    const res = await fetch(next.url + '/rewrite-me', {
      redirect: 'manual',
    })
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('another page')
  })

  test('should not apply trailing slash on load on client', async ({ browser }) => {
    await openPage(browser, next, '/another')
    await expect
      .poll(() => browser.evaluate<string>('next.router.isReady ? "yes": "no"'), {
        timeout: 30_000,
      })
      .toBe('yes')

    expect(await browser.evaluate<string>('location.pathname')).toBe('/another')

    await openPage(browser, next, '/another/')
    await expect
      .poll(() => browser.evaluate<string>('next.router.isReady ? "yes": "no"'), {
        timeout: 30_000,
      })
      .toBe('yes')

    expect(await browser.evaluate<string>('location.pathname')).toBe('/another/')
  })

  test.describe('pages dir', () => {
    runSharedTests('/')
  })

  test.describe('app dir - skip trailing slash redirect', () => {
    runSharedTests('/with-app-dir/')
  })
})
