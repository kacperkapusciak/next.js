import { once } from 'node:events'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import escapeStringRegexp from 'escape-string-regexp'
import { forceGate } from '../../../../support/gate.ts'
import { livePage, waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { evaluate, pageHTML, waitForElement } from '../../browser-wrapper.util.ts'
import { readText, retry } from '../../element-reads.util.ts'

// Ported from test/e2e/middleware-rewrites/test/middleware-rewrite-tests.ts

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'
// The source's `localTest`.
const localOnly = { skip: forceGate('!deploy') }

export function registerMiddlewareRewriteTests(
  source: string,
  group: 'rewrites' | 'navigation' | 'all'
) {
  const env: Record<string, string> = {}
  const next = createNextApp({
    source,
    setup: {
      files: {
        pages: fileRef('../app/pages'),
        'next.config.js': fileRef('../app/next.config.js'),
        'middleware.js': fileRef('../app/middleware.js'),
      },
      env,
    },
  })

  let externalServer: Server | undefined
  test.beforeAll(async () => {
    if (!isNextDeploy) {
      externalServer = createServer((req, res) => {
        res.setHeader('Connection', 'close')
        if (req.url?.startsWith('/api/echo-body')) {
          const chunks: Buffer[] = []
          req.on('data', (chunk: Buffer) => chunks.push(chunk))
          req.on('end', () => {
            res.writeHead(200, { 'content-type': 'text/plain' })
            res.end(Buffer.concat(chunks))
          })
          return
        }
        if (req.url?.startsWith('/api/echo-headers')) {
          res.writeHead(200, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ headers: req.headers }))
          return
        }
        res.writeHead(200, { 'content-type': 'text/html' })
        res.end('<!doctype html><html><body><h1>Example Domain</h1></body></html>')
      })
      await once(externalServer.listen(0, '127.0.0.1'), 'listening')
      const { port } = externalServer.address() as AddressInfo
      env.TEST_EXTERNAL_ORIGIN = `http://127.0.0.1:${port}`
    }
    await next.start()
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

  function registerRewrites() {
    test('should handle catch-all rewrite correctly', async ({ browser }) => {
      let requests: string[] = []

      await openPage(browser, next, '/', {
        waitHydration: false,
        beforePageLoad(page) {
          page.on('request', (request) => {
            const url = new URL(request.url())
            requests.push(url.pathname)
          })
        },
      })

      if (!isNextDev) {
        await browser.locator('#to-article-rewrite').hover()

        await retry(async () => {
          expect(requests.some((item) => item.includes('article'))).toBe(true)
        })
      }

      await browser.locator('#to-article-rewrite').click()

      const preQuery = JSON.parse(await readText(browser, 'pre'))
      expect(preQuery).toEqual({ slug: ['foo', 'bar', '123'] })
    })

    test('should handle next.config.js rewrite with body correctly', async () => {
      const body = JSON.stringify({ hello: 'world' })
      const res = await fetch(next.url + '/external-rewrite-body', {
        redirect: 'manual',
        method: 'POST',
        body,
      })
      expect(res.status).toBe(200)
      expect(await res.text()).toEqual(body)
    })

    test('should handle middleware rewrite with body correctly', async () => {
      const body = JSON.stringify({ hello: 'world' })
      const res = await fetch(next.url + '/middleware-external-rewrite-body', {
        redirect: 'manual',
        method: 'POST',
        body,
      })
      expect(res.status).toBe(200)
      expect(await res.text()).toEqual(body)
    })

    test('should handle middleware rewrite with body and headers correctly', async () => {
      const body = JSON.stringify({ hello: 'world' })
      const res = await fetch(next.url + '/middleware-external-rewrite-body-headers-return-body', {
        redirect: 'manual',
        method: 'POST',
        body,
      })

      expect(res.status).toBe(200)
      expect(await res.text()).toEqual(body)

      const resWithHeaders = await fetch(
        next.url + '/middleware-external-rewrite-body-headers-return-headers',
        {
          redirect: 'manual',
          method: 'POST',
          body,
        }
      )

      expect(resWithHeaders.status).toBe(200)
      const json = await resWithHeaders.json()
      expect(json.headers['x-hello-from-middleware1']).toBe('hello')
    })

    // Regression test for https://github.com/vercel/next.js/issues/94647.
    test('should preserve rewrite query and dynamic params in Pages API routes', async () => {
      const res = await fetch(next.url + '/foo/bar?key=value')

      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({
        // Deployed proxies include query values added while resolving rewrites
        // in the URL passed to the function. Locally they are only in req.query.
        url: isNextDeploy ? '/foo/bar?key=value&added=1&extra=2' : '/foo/bar?key=value',
        query: {
          key: 'value',
          added: '1',
          extra: '2',
          slug: ['bar'],
        },
      })
    })

    test('should handle static dynamic rewrite from middleware correctly', async ({ browser }) => {
      await openPage(browser, next, '/rewrite-to-static')

      await expect
        .poll(() => browser.evaluate('next.router.query.slug'), { timeout: 30_000 })
        .toBe('post-1')
      expect(await readText(browser, '#page')).toBe('/static-ssg/[slug]')
      expect(JSON.parse(await readText(browser, '#query'))).toEqual({
        slug: 'post-1',
      })
      expect(await readText(browser, '#pathname')).toBe('/static-ssg/[slug]')
      expect(await readText(browser, '#as-path')).toBe('/rewrite-to-static')
    })

    test('should handle static rewrite from next.config.js correctly', async ({ browser }) => {
      await openPage(browser, next, '/config-rewrite-to-dynamic-static/post-2')

      await expect
        .poll(() => browser.evaluate('next.router.query.rewriteSlug'), { timeout: 30_000 })
        .toBe('post-2')
      expect(
        JSON.parse(await browser.evaluate<string>('JSON.stringify(next.router.query)'))
      ).toEqual({
        rewriteSlug: 'post-2',
      })
      expect(await browser.evaluate('next.router.pathname')).toBe('/ssg')
      expect(await browser.evaluate('next.router.asPath')).toBe(
        '/config-rewrite-to-dynamic-static/post-2'
      )
    })

    test('should not have un-necessary data request on rewrite', async ({ browser }) => {
      await openPage(browser, next, '/to-blog/first', {
        waitHydration: false,
      })
      let requests: string[] = []

      livePage().on('request', (req) => {
        requests.push(new URL(req.url()).pathname)
      })

      await expect
        .poll(() => browser.evaluate(`next.router.isReady ? "yup" : "nope"`), { timeout: 30_000 })
        .toBe('yup')

      expect(
        requests.filter((url) => url === '/fallback-true-blog/first.json').length
      ).toBeLessThan(2)
    })

    test('should not mix component cache when navigating between dynamic routes', async ({
      browser,
    }) => {
      await openPage(browser, next, '/param-1')

      expect(await browser.evaluate('next.router.pathname')).toBe('/[param]')
      expect(await browser.evaluate('next.router.query.param')).toBe('param-1')

      await evaluate(browser, `next.router.push("/fallback-true-blog/first")`)
      await expect
        .poll(() => browser.evaluate('next.router.pathname'), { timeout: 30_000 })
        .toBe('/fallback-true-blog/[slug]')
      expect(await browser.evaluate('next.router.query.slug')).toBe('first')
      expect(await browser.evaluate('next.router.asPath')).toBe('/fallback-true-blog/first')

      await browser.back()
      await expect
        .poll(() => browser.evaluate('next.router.pathname'), { timeout: 30_000 })
        .toBe('/[param]')
      expect(await browser.evaluate('next.router.query.param')).toBe('param-1')
      expect(await browser.evaluate('next.router.asPath')).toBe('/param-1')
    })

    // TODO: investigate test failure during client navigation on deployment.
    test('should have props for afterFiles rewrite to SSG page', localOnly, async ({ browser }) => {
      await openPage(browser, next, '/')
      await evaluate(browser, `next.router.push("/afterfiles-rewrite-ssg")`)

      await expect
        .poll(() => browser.evaluate('next.router.isReady ? "yup": "nope"'), { timeout: 30_000 })
        .toBe('yup')
      await expect.poll(() => pageHTML(browser), { timeout: 30_000 }).toMatch(/"slug":"first"/)

      await openPage(browser, next, '/afterfiles-rewrite-ssg')
      await expect
        .poll(() => browser.evaluate('next.router.isReady ? "yup": "nope"'), { timeout: 30_000 })
        .toBe('yup')
      await expect.poll(() => pageHTML(browser), { timeout: 30_000 }).toMatch(/"slug":"first"/)
    })

    test('should hard navigate on 404 for data request', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.evaluate('window.beforeNav = 1')
      await evaluate(browser, `next.router.push("/to/some/404/path")`)
      await expect.poll(() => pageHTML(browser), { timeout: 30_000 }).toMatch(/custom 404 page/)
      expect(await browser.evaluate('location.pathname')).toBe('/to/some/404/path')
      expect(await browser.evaluate('window.beforeNav ?? null')).not.toBe(1)
    })

    // TODO: middleware effect headers aren't available here
    test(
      'includes the locale in rewrites by default',
      { skip: "TODO: middleware effect headers aren't available here" },
      async () => {
        const res = await fetch(next.url + `/rewrite-me-to-about`)
        expect(res.headers.get('x-middleware-rewrite')?.endsWith('/en/about')).toEqual(true)
      }
    )

    test('should rewrite correctly when navigating via history', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#override-with-internal-rewrite').click()
      await expect.poll(() => pageHTML(browser), { timeout: 30_000 }).toMatch(/Welcome Page A/)

      await browser.reload()
      await browser.back()
      await waitForElement(browser, '#override-with-internal-rewrite')
      await browser.forward()
      await expect.poll(() => pageHTML(browser), { timeout: 30_000 }).toMatch(/Welcome Page A/)
    })

    test('should rewrite correctly when navigating via history after query update', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await browser.locator('#override-with-internal-rewrite').click()
      await expect.poll(() => pageHTML(browser), { timeout: 30_000 }).toMatch(/Welcome Page A/)

      await browser.reload()
      await expect
        .poll(() => browser.evaluate(`!!window.next.router.isReady`), { timeout: 60_000 })
        .toBeTruthy()
      await browser.back()
      await waitForElement(browser, '#override-with-internal-rewrite')
      await browser.forward()
      await expect.poll(() => pageHTML(browser), { timeout: 30_000 }).toMatch(/Welcome Page A/)
    })

    test('should return HTML/data correctly for pre-rendered page', async () => {
      for (const slug of ['first', 'build-time-1', 'build-time-2', 'build-time-3']) {
        const res = await fetch(next.url + `/fallback-true-blog/${slug}`)
        expect(res.status).toBe(200)

        const $ = cheerio.load(await res.text())
        expect(JSON.parse($('#props').text())?.params).toEqual({
          slug,
        })

        const dataRes = await fetch(
          next.url + `/_next/data/${await next.get('buildId')}/en/fallback-true-blog/${slug}.json`,
          {
            headers: {
              'x-nextjs-data': '1',
            },
          }
        )
        expect(dataRes.status).toBe(200)
        expect((await dataRes.json())?.pageProps?.params).toEqual({
          slug,
        })
      }
    })

    test('should override with rewrite internally correctly', async ({ browser }) => {
      const res = await fetch(next.url + `/about?override=internal`, { redirect: 'manual' })

      expect(res.status).toBe(200)
      expect(await res.text()).toContain('Welcome Page A')

      await openPage(browser, next, '')
      await browser.locator('#override-with-internal-rewrite').click()
      await expect.poll(() => pageHTML(browser), { timeout: 30_000 }).toMatch(/Welcome Page A/)
      expect(await browser.evaluate('window.location.pathname')).toBe(`/about`)
      expect(await browser.evaluate('window.location.search')).toBe('?override=internal')
    })

    test(`should rewrite to data urls for incoming data request internally rewritten`, async () => {
      const res = await fetch(
        next.url + `/_next/data/${await next.get('buildId')}/es/about.json?override=internal`,
        { redirect: 'manual', headers: { 'x-nextjs-data': '1' } }
      )
      const json = await res.json()
      expect(json.pageProps).toEqual({ abtest: true })
    })

    test('should override with rewrite externally correctly', async ({ browser }) => {
      const res = await fetch(next.url + `/about?override=external`, { redirect: 'manual' })

      expect(res.status).toBe(200)
      expect(await res.text()).toContain('Example Domain')

      await openPage(browser, next, '')
      await browser.locator('#override-with-external-rewrite').click()
      await expect.poll(() => pageHTML(browser), { timeout: 30_000 }).toMatch(/Example Domain/)
      await expect
        .poll(() => browser.evaluate('window.location.pathname'), { timeout: 30_000 })
        .toBe(`/about`)
      await expect
        .poll(() => browser.evaluate('window.location.search'), { timeout: 30_000 })
        .toBe('?override=external')
    })

    test(`should rewrite to the external url for incoming data request externally rewritten`, async ({
      browser,
    }) => {
      await openPage(
        browser,
        next,
        `/_next/data/${await next.get('buildId')}/es/about.json?override=external`
      )
      await expect.poll(() => pageHTML(browser), { timeout: 30_000 }).toMatch(/Example Domain/)
    })

    test('should rewrite to fallback: true page successfully', async ({ browser }) => {
      const randomSlug = `another-${Date.now()}`
      const res2 = await fetch(next.url + `/to-blog/${randomSlug}`)
      expect(res2.status).toBe(200)
      expect(await res2.text()).toContain('Loading...')

      const randomSlug2 = `another-${Date.now()}`
      await openPage(browser, next, `/to-blog/${randomSlug2}`)

      await expect
        .poll(
          async () => {
            const props = JSON.parse(await readText(browser, '#props'))
            return props.params.slug === randomSlug2 ? 'success' : JSON.stringify(props)
          },
          { timeout: 30_000 }
        )
        .toBe('success')
    })
  }

  function registerNavigation() {
    test('should allow to opt-out prefetch caching', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.setCookies([{ url: next.url, name: 'about-bypass', value: '1' }])
      await browser.reload()
      await browser.evaluate('window.__SAME_PAGE = true')
      await browser.locator('#link-with-rewritten-url').click()
      await waitForElement(browser, '.refreshed')
      await browser.clearCookies()
      expect(await browser.evaluate('window.__SAME_PAGE')).toBe(true)
      expect(await readText(browser, '.title')).toEqual('About Bypassed Page')
    })

    if (!isNextDev) {
      test('should opt out of prefetch caching for dynamic routes', async ({ browser }) => {
        await openPage(browser, next, '/')
        await browser.evaluate('window.__SAME_PAGE = true')
        await waitForIdleNetwork()
        let hasResolvedPrefetch = false

        livePage().on('response', async (res) => {
          const req = res.request()
          const headers = await req.allHeaders()
          if (headers['purpose'] === 'prefetch' && req.url().includes('/dynamic-no-cache/1')) {
            hasResolvedPrefetch = true
          }
        })

        await browser.locator("[href='/dynamic-no-cache/1']").hover()

        await retry(async () => {
          expect(hasResolvedPrefetch).toBe(true)
        })

        await browser.locator("[href='/dynamic-no-cache/1']").click()

        await waitForElement(browser, '#dynamic-page')
        expect(await readText(browser, '#dynamic-page')).toBe('Page 2')
        expect(await browser.evaluate('window.__SAME_PAGE')).toBe(true)
      })

      test('should not prefetch non-SSG routes', async ({ browser }) => {
        await openPage(browser, next, '/')

        await expect
          .poll(
            async () => {
              const hrefs = await browser.evaluate<string[]>(`Object.keys(window.next.router.sdc)`)
              for (const url of ['/en/ssg.json']) {
                if (!hrefs.some((href) => href.includes(url))) {
                  return JSON.stringify(hrefs, null, 2)
                }
              }
              return 'yes'
            },
            { timeout: 30_000 }
          )
          .toBe('yes')
      })
    }

    test(`should allow to rewrite keeping the locale in pathname`, async () => {
      const res = await fetch(next.url + '/fr/country?country=spain')
      const html = await res.text()
      const $ = cheerio.load(html)
      expect($('#locale').text()).toBe('fr')
      expect($('#country').text()).toBe('spain')
    })

    test(`should allow to rewrite to a different locale`, async () => {
      const res = await fetch(next.url + '/country?my-locale=es')
      const html = await res.text()
      const $ = cheerio.load(html)
      expect($('#locale').text()).toBe('es')
      expect($('#country').text()).toBe('us')
    })

    test(`should behave consistently on recursive rewrites`, async ({ browser }) => {
      const res = await fetch(next.url + `/rewrite-me-to-about?override=internal`)
      const html = await res.text()
      const $ = cheerio.load(html)
      expect($('.title').text()).toBe('About Page')

      await openPage(browser, next, `/`)
      await browser.locator('#rewrite-me-to-about').click()
      await expect
        .poll(() => browser.evaluate(`window.location.pathname`), { timeout: 30_000 })
        .toBe(`/rewrite-me-to-about`)
      expect(await readText(browser, '.title')).toEqual('About Page')
    })

    test(`should allow to switch locales`, async ({ browser }) => {
      await openPage(browser, next, '/i18n')
      await waitForElement(browser, '.en')
      await browser.locator('#link-ja').click()
      await waitForElement(browser, '.ja')
      await browser.locator('#link-en').click()
      await waitForElement(browser, '.en')
      await browser.locator('#link-fr').click()
      await waitForElement(browser, '.fr')
      await browser.locator('#link-ja2').click()
      await waitForElement(browser, '.ja')
      await browser.locator('#link-en2').click()
      await waitForElement(browser, '.en')
    })

    test('should allow to rewrite to a `beforeFiles` rewrite config', async ({ browser }) => {
      const res = await fetch(next.url + `/rewrite-to-beforefiles-rewrite`)
      expect(res.status).toBe(200)
      expect(await res.text()).toContain('Welcome Page A')

      await openPage(browser, next, '/')
      await browser.locator('#rewrite-to-beforefiles-rewrite').click()
      await expect.poll(() => pageHTML(browser), { timeout: 30_000 }).toMatch(/Welcome Page A/)
      expect(await browser.evaluate('window.location.pathname')).toBe(
        `/rewrite-to-beforefiles-rewrite`
      )
    })

    test('should allow to rewrite to a `afterFiles` rewrite config', async ({ browser }) => {
      const res = await fetch(next.url + `/rewrite-to-afterfiles-rewrite`)
      expect(res.status).toBe(200)
      expect(await res.text()).toContain('Welcome Page B')

      await openPage(browser, next, '/')
      await browser.locator('#rewrite-to-afterfiles-rewrite').click()
      await expect.poll(() => pageHTML(browser), { timeout: 30_000 }).toMatch(/Welcome Page B/)
      expect(await browser.evaluate('window.location.pathname')).toBe(
        `/rewrite-to-afterfiles-rewrite`
      )
    })

    test('should have correct query info for dynamic route after query hydration', async ({
      browser,
    }) => {
      await openPage(browser, next, '/fallback-true-blog/first?hello=world')

      await expect
        .poll(
          () =>
            browser.evaluate(
              'next.router.query.hello === "world" ? "success" : JSON.stringify(next.router.query)'
            ),
          { timeout: 30_000 }
        )
        .toBe('success')

      expect(await browser.evaluate('next.router.query')).toEqual({
        slug: 'first',
        hello: 'world',
      })
      expect(await browser.evaluate('location.pathname')).toBe('/fallback-true-blog/first')
      expect(await browser.evaluate('location.search')).toBe('?hello=world')
    })

    test('should handle shallow navigation correctly (non-dynamic page)', async ({ browser }) => {
      await openPage(browser, next, '/about')
      const requests: string[] = []

      livePage().on('request', (req) => {
        const url = req.url()
        if (url.includes('_next/data')) requests.push(url)
      })

      await evaluate(
        browser,
        `next.router.push('/about?hello=world', undefined, { shallow: true })`
      )
      await expect
        .poll(() => browser.evaluate(`next.router.query.hello`), { timeout: 30_000 })
        .toBe('world')

      expect(await browser.evaluate(`next.router.pathname`)).toBe('/about')
      expect(
        JSON.parse(await browser.evaluate<string>(`JSON.stringify(next.router.query)`))
      ).toEqual({
        hello: 'world',
      })
      expect(await browser.evaluate('location.pathname')).toBe('/about')
      expect(await browser.evaluate('location.search')).toBe('?hello=world')

      await evaluate(browser, `next.router.push('/about', undefined, { shallow: true })`)
      await expect
        .poll(() => browser.evaluate(`next.router.query.hello || 'empty'`), { timeout: 30_000 })
        .toBe('empty')

      expect(await browser.evaluate(`next.router.pathname`)).toBe('/about')
      expect(
        JSON.parse(await browser.evaluate<string>(`JSON.stringify(next.router.query)`))
      ).toEqual({})
      expect(await browser.evaluate('location.pathname')).toBe('/about')
      expect(await browser.evaluate('location.search')).toBe('')
    })

    test('should handle shallow navigation correctly (dynamic page)', async ({ browser }) => {
      await openPage(browser, next, '/fallback-true-blog/first')

      await expect
        .poll(
          async () => {
            await browser.locator('#to-query-shallow').click()
            return browser.evaluate('location.search')
          },
          { timeout: 30_000 }
        )
        .toBe('?hello=world')

      expect(await browser.evaluate(`next.router.pathname`)).toBe('/fallback-true-blog/[slug]')
      expect(
        JSON.parse(await browser.evaluate<string>(`JSON.stringify(next.router.query)`))
      ).toEqual({
        hello: 'world',
        slug: 'first',
      })
      expect(await browser.evaluate('location.pathname')).toBe('/fallback-true-blog/first')
      expect(await browser.evaluate('location.search')).toBe('?hello=world')

      await browser.locator('#to-no-query-shallow').click()
      await expect
        .poll(() => browser.evaluate(`next.router.query.slug`), { timeout: 30_000 })
        .toBe('second')

      expect(await browser.evaluate(`next.router.pathname`)).toBe('/fallback-true-blog/[slug]')
      expect(
        JSON.parse(await browser.evaluate<string>(`JSON.stringify(next.router.query)`))
      ).toEqual({
        slug: 'second',
      })
      expect(await browser.evaluate('location.pathname')).toBe('/fallback-true-blog/second')
      expect(await browser.evaluate('location.search')).toBe('')
    })

    test('should resolve dynamic route after rewrite correctly', async ({ browser }) => {
      await openPage(browser, next, '/fallback-true-blog/first', {
        waitHydration: false,
      })
      let requests: string[] = []
      const buildId = await next.get<string>('buildId')

      livePage().on('request', (req) => {
        const url = new URL(req.url().replace(new RegExp(escapeStringRegexp(buildId)), 'BUILD_ID'))
          .pathname

        if (url.includes('_next/data')) requests.push(url)
      })

      // wait for initial query update request
      await expect
        .poll(
          async () => {
            const didReq = await browser.evaluate('next.router.isReady')
            if (requests.length > 0 || didReq) {
              requests = []
              return 'yup'
            }
          },
          { timeout: 30_000 }
        )
        .toBe('yup')

      expect(await browser.evaluate(`next.router.pathname`)).toBe('/fallback-true-blog/[slug]')
      expect(
        JSON.parse(await browser.evaluate<string>(`JSON.stringify(next.router.query)`))
      ).toEqual({
        slug: 'first',
      })
      expect(await browser.evaluate('location.pathname')).toBe('/fallback-true-blog/first')
      expect(await browser.evaluate('location.search')).toBe('')

      await evaluate(browser, `next.router.push('/fallback-true-blog/rewritten')`)
      await expect.poll(() => pageHTML(browser), { timeout: 30_000 }).toMatch(/About Page/)

      expect(await browser.evaluate(`next.router.pathname`)).toBe('/about')
      expect(
        JSON.parse(await browser.evaluate<string>(`JSON.stringify(next.router.query)`))
      ).toEqual({})
      expect(await browser.evaluate('location.pathname')).toBe('/fallback-true-blog/rewritten')
      expect(await browser.evaluate('location.search')).toBe('')
      expect(
        requests.some((req) => req === `/_next/data/BUILD_ID/en/fallback-true-blog/rewritten.json`)
      ).toBe(true)

      await evaluate(browser, `next.router.push('/fallback-true-blog/second')`)
      await expect
        .poll(() => browser.evaluate(`next.router.pathname`), { timeout: 30_000 })
        .toBe('/fallback-true-blog/[slug]')

      expect(await browser.evaluate(`next.router.pathname`)).toBe('/fallback-true-blog/[slug]')
      expect(
        JSON.parse(await browser.evaluate<string>(`JSON.stringify(next.router.query)`))
      ).toEqual({
        slug: 'second',
      })
      expect(await browser.evaluate('location.pathname')).toBe('/fallback-true-blog/second')
      expect(await browser.evaluate('location.search')).toBe('')
    })
  }

  function testsWithLocale(locale = '') {
    const label = locale ? `${locale} ` : ``

    function getCookieFromResponse(res: Response, cookieName: string) {
      const cookieArray = res.headers.getSetCookie()
      for (const cookie of cookieArray) {
        const individualCookieParams = cookie.split(';', 1)
        const individualCookie = individualCookieParams[0].split('=', 2)
        if (individualCookie[0] === cookieName) {
          return individualCookie[1]
        }
      }
      return -1
    }

    test(`${label}should add a cookie and rewrite to a/b test`, async ({ browser }) => {
      const res = await fetch(next.url + `${locale}/rewrite-to-ab-test`)
      const html = await res.text()
      const $ = cheerio.load(html)
      // Set-Cookie header with Expires should not be split into two
      expect(res.headers.getSetCookie()).toHaveLength(1)
      const bucket = getCookieFromResponse(res, 'bucket')
      const expectedText = bucket === 'a' ? 'Welcome Page A' : 'Welcome Page B'
      await openPage(browser, next, `${locale}/rewrite-to-ab-test`)
      expect(await browser.evaluate(`window.location.pathname`)).toBe(
        `${locale}/rewrite-to-ab-test`
      )
      // -1 is returned if bucket was not found in func getCookieFromResponse
      expect(bucket).not.toBe(-1)
      expect($('.title').text()).toBe(expectedText)
    })

    test(`${label}should clear query parameters`, async () => {
      const res = await fetch(
        next.url + `${locale}/clear-query-params?a=1&b=2&foo=bar&allowed=kept`
      )
      const html = await res.text()
      const $ = cheerio.load(html)
      expect(JSON.parse($('#my-query-params').text())).toEqual({
        allowed: 'kept',
      })
    })

    test(`${label}should rewrite to about page`, async ({ browser }) => {
      const res = await fetch(next.url + `${locale}/rewrite-me-to-about`)
      const html = await res.text()
      const $ = cheerio.load(html)
      await openPage(browser, next, `${locale}/rewrite-me-to-about`)
      expect(await browser.evaluate(`window.location.pathname`)).toBe(
        `${locale}/rewrite-me-to-about`
      )
      expect($('.title').text()).toBe('About Page')
    })

    test(`${label}support colons in path`, async ({ browser }) => {
      const path = `${locale}/not:param`
      const res = await fetch(next.url + path)
      const html = await res.text()
      const $ = cheerio.load(html)
      expect($('#props').text()).toBe('not:param')
      await openPage(browser, next, path)
      expect(await browser.evaluate(`window.location.pathname`)).toBe(path)
    })

    test(`${label}can rewrite to path with colon`, async ({ browser }) => {
      const path = `${locale}/rewrite-me-with-a-colon`
      const res = await fetch(next.url + path)
      const html = await res.text()
      const $ = cheerio.load(html)
      expect($('#props').text()).toBe('with:colon')
      await openPage(browser, next, path)
      expect(await browser.evaluate(`window.location.pathname`)).toBe(path)
    })

    test(`${label}can rewrite from path with colon`, async ({ browser }) => {
      const path = `${locale}/colon:here`
      const res = await fetch(next.url + path)
      const html = await res.text()
      const $ = cheerio.load(html)
      expect($('#props').text()).toBe('no-colon-here')
      await openPage(browser, next, path)
      expect(await browser.evaluate(`window.location.pathname`)).toBe(path)
    })

    test(`${label}can rewrite from path with colon and retain query parameter`, async ({
      browser,
    }) => {
      const path = `${locale}/colon:here?qp=arg`
      const res = await fetch(next.url + path)
      const html = await res.text()
      const $ = cheerio.load(html)
      expect($('#props').text()).toBe('no-colon-here')
      expect($('#qp').text()).toBe('arg')
      await openPage(browser, next, path)
      expect(
        await browser.evaluate(`window.location.href.replace(window.location.origin, '')`)
      ).toBe(path)
    })

    test(`${label}can rewrite to path with colon and retain query parameter`, async ({
      browser,
    }) => {
      const path = `${locale}/rewrite-me-with-a-colon?qp=arg`
      const res = await fetch(next.url + path)
      const html = await res.text()
      const $ = cheerio.load(html)
      expect($('#props').text()).toBe('with:colon')
      expect($('#qp').text()).toBe('arg')
      await openPage(browser, next, path)
      expect(
        await browser.evaluate(`window.location.href.replace(window.location.origin, '')`)
      ).toBe(path)
    })

    // This assertion uses a local hostname to reach the test server.
    test(`${label}should rewrite when not using localhost`, localOnly, async () => {
      const customUrl = new URL(next.url)
      customUrl.hostname = 'localtest.me'

      const res = await fetch(new URL(`${locale}/rewrite-me-without-hard-navigation`, customUrl))
      const html = await res.text()
      const $ = cheerio.load(html)
      expect($('.title').text()).toBe('About Page')
    })

    test(`${label}should rewrite to Vercel`, async () => {
      const res = await fetch(next.url + `${locale}/rewrite-me-to-vercel`)
      const html = await res.text()
      // const browser = await next.browser('/rewrite-me-to-vercel')
      // TODO: running this to chech the window.location.pathname hangs for some reason;
      expect(html).toContain('Example Domain')
    })

    test(`${label}should rewrite without hard navigation`, async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.evaluate('window.__SAME_PAGE = true')
      await browser.locator('#link-with-rewritten-url').click()
      await waitForElement(browser, '.refreshed')
      expect(await browser.evaluate('window.__SAME_PAGE')).toBe(true)
      expect(await readText(browser, '.middleware')).toEqual('foo')
    })

    test(`${label}should not call middleware with shallow push`, async ({ browser }) => {
      await openPage(browser, next, '')
      await browser.locator('#link-to-shallow-push').click()
      await expect
        .poll(
          () =>
            browser.evaluate(
              'new URL(window.location.href).searchParams.get("path") === "rewrite-me-without-hard-navigation"'
            ),
          { timeout: 60_000 }
        )
        .toBeTruthy()
      const error = await waitForElement(browser, '.refreshed', { timeout: 500 }).then(
        () => undefined,
        (reason: unknown) => reason
      )
      expect(error).toBeDefined()
    })

    test(`${label}should correctly rewriting to a different dynamic path`, async ({ browser }) => {
      await openPage(browser, next, '/dynamic-replace', { recordLogs: true })
      expect(await readText(browser, '.title')).toEqual('Parts page')
      const logs = await browserLogs(browser)
      expect(logs.filter((log) => log.source !== 'log' && log.source !== 'info')).toEqual([])
    })

    // Two tests in the source share this title when both groups run, which e2e refuses.
    test(`${label}should not have unexpected errors`, async () => {
      expect(await next.get<string>('cliOutput')).not.toContain('unhandledRejection')
      expect(await next.get<string>('cliOutput')).not.toContain('ECONNRESET')
    })
  }

  if (group !== 'navigation') {
    registerRewrites()
  }
  if (group !== 'rewrites') {
    registerNavigation()
  }
  if (group !== 'navigation') {
    testsWithLocale()
  }
  if (group !== 'rewrites') {
    testsWithLocale('/fr')
  }
}
