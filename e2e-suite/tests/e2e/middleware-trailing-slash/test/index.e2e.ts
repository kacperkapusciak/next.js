// Ported from test/e2e/middleware-trailing-slash/test/index.test.ts
import { readFileSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const readJson = async (file: string) => JSON.parse(await readFile(file, 'utf8'))

/** `elementByCss().text()`: waits for the first match, then reads it once. */
async function text(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return (await element.textContent()) ?? ''
}

test.describe('Middleware Runtime trailing slash', () => {
  const next = createNextApp({
    source: 'test/e2e/middleware-trailing-slash/test/index.test.ts',
    setup: {
      files: {
        'next.config.js': fileRef('../app/next.config.js'),
        'middleware.js': fileRef('../app/middleware.js'),
        pages: fileRef('../app/pages'),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  function runTests() {
    test.describe('with .html extension', () => {
      test('should work when requesting the page directly', async () => {
        const $ = cheerio.load(
          await (
            await fetch(next.url + '/product/shirts_and_tops/mens_ua_playoff_polo_2.0/1327037.html')
          ).text()
        )
        expect($('#text').text()).toBe(
          'Param found: shirts_and_tops, mens_ua_playoff_polo_2.0, 1327037.html'
        )
      })

      test('should work using browser', async ({ browser }) => {
        await openPage(
          browser,
          next,
          '/product/shirts_and_tops/mens_ua_playoff_polo_2.0/1327037.html'
        )
        await expect(browser.locator('#text')).toHaveText(
          'Param found: shirts_and_tops, mens_ua_playoff_polo_2.0, 1327037.html'
        )
      })

      test('should work when navigating', async ({ browser }) => {
        await openPage(browser, next, '/html-links')
        await browser.locator('#with-html').click()
        await expect(browser.locator('#text')).toHaveText(
          'Param found: shirts_and_tops, mens_ua_playoff_polo_2.0, 1327037.html',
          { timeout: 10_000 }
        )
      })
    })

    test.describe('without .html extension', () => {
      test('should work when requesting the page directly', async () => {
        const $ = cheerio.load(
          await (
            await fetch(next.url + '/product/shirts_and_tops/mens_ua_playoff_polo_2.0/1327037')
          ).text()
        )
        expect($('#text').text()).toBe(
          'Param found: shirts_and_tops, mens_ua_playoff_polo_2.0, 1327037'
        )
      })

      test('should work using browser', async ({ browser }) => {
        await openPage(browser, next, '/product/shirts_and_tops/mens_ua_playoff_polo_2.0/1327037')
        await expect(browser.locator('#text')).toHaveText(
          'Param found: shirts_and_tops, mens_ua_playoff_polo_2.0, 1327037'
        )
      })

      test('should work when navigating', async ({ browser }) => {
        await openPage(browser, next, '/html-links')
        await browser.locator('#without-html').click()
        await expect(browser.locator('#text')).toHaveText(
          'Param found: shirts_and_tops, mens_ua_playoff_polo_2.0, 1327037',
          { timeout: 10_000 }
        )
      })
    })

    if (isNextDev) {
      test('refreshes the page when middleware changes ', async ({ browser }) => {
        await openPage(browser, next, `/about/`)
        await browser.evaluate('window.didrefresh = "hello"')
        await expect(browser.locator('h1').first()).toHaveText('AboutA')

        const middlewarePath = join(next.testDir, '/middleware.js')
        const originalContent = readFileSync(middlewarePath, 'utf-8')
        const editedContent = originalContent.replace('/about/a', '/about/b')

        try {
          writeFileSync(middlewarePath, editedContent)
          await expect(browser.locator('h1').first()).toHaveText('AboutB', { timeout: 3_000 })
          expect(await browser.evaluate('window.itdidnotrefresh')).not.toBe('hello')
        } finally {
          writeFileSync(middlewarePath, originalContent)
        }
      })
    }

    if (!isNextDev) {
      test('should have valid middleware field in manifest', async () => {
        const manifest = await readJson(join(next.testDir, '.next/server/middleware-manifest.json'))
        const middlewareWithoutEnvs = {
          ...manifest.middleware['/'],
        }
        delete middlewareWithoutEnvs.env
        expect(middlewareWithoutEnvs).toMatchObject({
          name: 'middleware',
          page: '/',
          matchers: [{ regexp: '^/.*$', originalSource: '/:path*' }],
          wasm: [],
          assets: [],
        })
        expect(Array.isArray(middlewareWithoutEnvs.files)).toBe(true)
        expect(middlewareWithoutEnvs.entrypoint).toMatch(/^server\/.+\.(?:js|mjs|cjs)$/)
        expect(middlewareWithoutEnvs.files).toContain(middlewareWithoutEnvs.entrypoint)
      })

      test('should have correct files in manifest', async () => {
        const manifest = await readJson(join(next.testDir, '.next/server/middleware-manifest.json'))
        for (const key of Object.keys(manifest.middleware)) {
          const middleware = manifest.middleware[key]
          expect(middleware.entrypoint).toMatch(/^server\/.+\.(?:js|mjs|cjs)$/)
          expect(middleware.files).toContain(middleware.entrypoint)
          expect(middleware.files).not.toContain(expect.stringContaining('static/chunks/'))
        }
      })

      test('should not run middleware for on-demand revalidate', async () => {
        const bypassToken = (await readJson(join(next.testDir, '.next/server/preview-props.json')))
          .previewModeId

        const res = await fetch(next.url + '/ssg/first/', {
          headers: {
            'x-prerender-revalidate': bypassToken,
          },
        })
        expect(res.status).toBe(200)
        expect(res.headers.get('x-middleware')).toBeFalsy()
        expect(res.headers.get('x-nextjs-cache')).toBe('REVALIDATED')
      })
    }

    test('should have init header for NextResponse.redirect', async () => {
      const res = await fetch(next.url + '/redirect-to-somewhere/', {
        redirect: 'manual',
      })
      expect(res.status).toBe(307)
      expect(new URL(res.headers.get('location')!, 'http://n').pathname).toBe('/somewhere/')
      expect(res.headers.get('x-redirect-header')).toBe('hi')
    })

    test('should have correct query values for rewrite to ssg page', async ({ browser }) => {
      await openPage(browser, next, '/to-ssg/')
      await browser.evaluate('window.beforeNav = 1')

      await expect(browser.locator('body').first()).toHaveText(/\/to-ssg/, { timeout: 30_000 })

      expect(JSON.parse(await text(browser, '#query'))).toEqual({
        from: 'middleware',
        slug: 'hello',
      })
      expect(JSON.parse(await text(browser, '#props')).params).toEqual({
        slug: 'hello',
      })
      await expect(browser.locator('#pathname')).toHaveText('/ssg/[slug]')
      await expect(browser.locator('#as-path')).toHaveText('/to-ssg/')
    })

    test('should have correct dynamic route params on client-transition to dynamic route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/404')
      await expect
        .poll(() => browser.evaluate('next.router.isReady ? "yes" : "no"'), { timeout: 30_000 })
        .toBe('yes')
      await browser.evaluate('window.beforeNav = 1')
      await browser.evaluate('window.next.router.push("/blog/first")')
      await browser.locator('#blog').waitFor({ timeout: 10_000 })

      expect(JSON.parse(await text(browser, '#query'))).toEqual({
        slug: 'first',
      })
      expect(JSON.parse(await text(browser, '#props')).params).toEqual({
        slug: 'first',
      })
      await expect(browser.locator('#pathname')).toHaveText('/blog/[slug]')
      await expect(browser.locator('#as-path')).toHaveText('/blog/first/')

      await browser.evaluate('window.next.router.push("/blog/second")')
      await expect(browser.locator('body').first()).toHaveText(/"slug":"second"/, {
        timeout: 30_000,
      })

      expect(JSON.parse(await text(browser, '#query'))).toEqual({
        slug: 'second',
      })
      expect(JSON.parse(await text(browser, '#props')).params).toEqual({
        slug: 'second',
      })
      await expect(browser.locator('#pathname')).toHaveText('/blog/[slug]')
      await expect(browser.locator('#as-path')).toHaveText('/blog/second/')
    })

    test('should have correct dynamic route params for middleware rewrite to dynamic route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/404')
      await expect
        .poll(() => browser.evaluate('next.router.isReady ? "yes" : "no"'), { timeout: 30_000 })
        .toBe('yes')
      await browser.evaluate('window.beforeNav = 1')
      await browser.evaluate('window.next.router.push("/rewrite-to-dynamic")')
      await browser.locator('#blog').waitFor({ timeout: 10_000 })

      expect(JSON.parse(await text(browser, '#query'))).toEqual({
        slug: 'from-middleware',
        some: 'middleware',
      })
      expect(JSON.parse(await text(browser, '#props')).params).toEqual({
        slug: 'from-middleware',
      })
      await expect(browser.locator('#pathname')).toHaveText('/blog/[slug]')
      await expect(browser.locator('#as-path')).toHaveText('/rewrite-to-dynamic/')
    })

    test('should have correct route params for chained rewrite from middleware to config rewrite', async ({
      browser,
    }) => {
      await openPage(browser, next, '/404')
      await expect
        .poll(() => browser.evaluate('next.router.isReady ? "yes" : "no"'), { timeout: 30_000 })
        .toBe('yes')
      await browser.evaluate('window.beforeNav = 1')
      await browser.evaluate('window.next.router.push("/rewrite-to-config-rewrite")')
      await browser.locator('#blog').waitFor({ timeout: 10_000 })

      expect(JSON.parse(await text(browser, '#query'))).toEqual({
        slug: 'middleware-rewrite',
        hello: 'config',
        some: 'middleware',
      })
      expect(JSON.parse(await text(browser, '#props')).params).toEqual({
        slug: 'middleware-rewrite',
      })
      await expect(browser.locator('#pathname')).toHaveText('/blog/[slug]')
      await expect(browser.locator('#as-path')).toHaveText('/rewrite-to-config-rewrite/')
    })

    test('should have correct route params for rewrite from config dynamic route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/404')
      await expect
        .poll(() => browser.evaluate('next.router.isReady ? "yes" : "no"'), { timeout: 30_000 })
        .toBe('yes')
      await browser.evaluate('window.beforeNav = 1')
      await browser.evaluate('window.next.router.push("/rewrite-3")')
      await browser.locator('#blog').waitFor({ timeout: 10_000 })

      expect(JSON.parse(await text(browser, '#query'))).toEqual({
        slug: 'middleware-rewrite',
        hello: 'config',
      })
      expect(JSON.parse(await text(browser, '#props')).params).toEqual({
        slug: 'middleware-rewrite',
      })
      await expect(browser.locator('#pathname')).toHaveText('/blog/[slug]')
      await expect(browser.locator('#as-path')).toHaveText('/rewrite-3/')
    })

    test('should have correct route params for rewrite from config non-dynamic route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/404')
      await browser.evaluate('window.beforeNav = 1')
      await browser.evaluate('window.next.router.push("/rewrite-1")')

      await expect
        .poll(() => browser.evaluate('document.documentElement.innerHTML'), { timeout: 30_000 })
        .toMatch(/Hello World/)

      expect(await browser.evaluate('window.next.router.query')).toEqual({
        from: 'config',
      })
    })

    test('should redirect the same for direct visit and client-transition', async ({ browser }) => {
      const res = await fetch(next.url + `/redirect-1/`, {
        redirect: 'manual',
      })
      expect(res.status).toBe(307)
      expect(new URL(res.headers.get('location')!, 'http://n').pathname).toBe('/somewhere/else/')

      await openPage(browser, next, `/`)
      await browser.evaluate(`next.router.push('/redirect-1')`)
      await expect
        .poll(() => browser.evaluate('location.pathname'), { timeout: 30_000 })
        .toBe('/somewhere/else/')
    })

    test('should rewrite the same for direct visit and client-transition', async ({ browser }) => {
      const res = await fetch(next.url + `/rewrite-1/`)
      expect(res.status).toBe(200)
      expect(await res.text()).toContain('Hello World')

      await openPage(browser, next, `/404`)
      await expect
        .poll(() => browser.evaluate('next.router.isReady ? "yes" : "nope"'), { timeout: 30_000 })
        .toBe('yes')
      await browser.evaluate('window.beforeNav = 1')
      await browser.evaluate(`next.router.push('/rewrite-1')`)
      await expect
        .poll(() => browser.evaluate('document.documentElement.innerHTML'), { timeout: 30_000 })
        .toContain('Hello World')
      expect(await browser.evaluate('window.beforeNav')).toBe(1)
    })

    test('should rewrite correctly for non-SSG/SSP page', async ({ browser }) => {
      const res = await fetch(next.url + `/rewrite-2/`)
      expect(res.status).toBe(200)
      expect(await res.text()).toContain('AboutA')

      await openPage(browser, next, `/404`)
      await browser.evaluate(`next.router.push('/rewrite-2')`)
      await expect
        .poll(() => browser.evaluate('document.documentElement.innerHTML'), { timeout: 30_000 })
        .toContain('AboutA')
    })

    test('should respond with 400 on decode failure', async () => {
      const res = await fetch(next.url + `/%2/`)
      expect(res.status).toBe(400)

      if (!isNextDev) {
        expect(await res.text()).toContain('Bad Request')
      }
    })

    test(`should validate & parse request url from any route`, async () => {
      const res = await fetch(next.url + `/static/`)

      expect(res.headers.get('req-url-basepath')).toBeFalsy()
      expect(res.headers.get('req-url-pathname')).toBe('/static/')

      const { pathname, params } = JSON.parse(res.headers.get('req-url-params')!)
      expect(pathname).toBe(undefined)
      expect(params).toEqual(undefined)

      expect(res.headers.get('req-url-query')).not.toBe('bar')
    })

    test('should trigger middleware for data requests', async ({ browser }) => {
      await openPage(browser, next, `/ssr-page`)
      await expect(browser.locator('h1').first()).toHaveText('Bye Cruel World')
      const res = await fetch(next.url + `/_next/data/${await next.get('buildId')}/ssr-page.json`, {
        headers: {
          'x-nextjs-data': '1',
        },
      })
      const json = await res.json()
      expect(json.pageProps.message).toEqual('Bye Cruel World')
    })

    test('should normalize data requests into page requests', async () => {
      const res = await fetch(next.url + `/_next/data/${await next.get('buildId')}/send-url.json`, {
        headers: {
          'x-nextjs-data': '1',
        },
      })
      expect(res.headers.get('req-url-path')).toEqual('/send-url/')
    })

    test('should keep non data requests in their original shape', async () => {
      const res = await fetch(
        next.url + `/_next/static/${await next.get('buildId')}/_devMiddlewareManifest.json?foo=1`
      )
      expect(res.headers.get('req-url-path')).toEqual(
        `/_next/static/${await next.get('buildId')}/_devMiddlewareManifest.json?foo=1`
      )
    })

    test('should add a rewrite header on data requests for rewrites', async () => {
      const res = await fetch(next.url + `/ssr-page/`)
      const dataRes = await fetch(
        next.url + `/_next/data/${await next.get('buildId')}/ssr-page.json`,
        { headers: { 'x-nextjs-data': '1' } }
      )
      const json = await dataRes.json()
      expect(json.pageProps.message).toEqual('Bye Cruel World')
      expect(res.headers.get('x-nextjs-matched-path')).toBeNull()
      expect(dataRes.headers.get('x-nextjs-matched-path')).toEqual(`/ssr-page-2`)
    })

    test('allows shallow linking with middleware', async ({ browser }) => {
      await openPage(browser, next, '/sha/')
      const getMessageContents = () => text(browser, '#message-contents')
      const ssrMessage = await getMessageContents()
      const requests: string[] = []

      livePage().on('request', (x) => {
        requests.push(x.url())
      })

      await browser.locator('#deep-link').click()
      await browser.locator('[data-query-hello="goodbye"]').first().waitFor({ timeout: 10_000 })
      const deepLinkMessage = await getMessageContents()
      expect(deepLinkMessage).not.toEqual(ssrMessage)

      // Changing the route with a shallow link should not cause a server request
      await browser.locator('#shallow-link').click()
      await browser.locator('[data-query-hello="world"]').first().waitFor({ timeout: 10_000 })
      expect(await getMessageContents()).toEqual(deepLinkMessage)

      // Check that no server requests were made to ?hello=world,
      // as it's a shallow request.
      expect(requests.filter((req) => req.includes('_next/data'))).toEqual([
        `${next.url}/_next/data/${await next.get('buildId')}/sha.json?hello=goodbye`,
      ])
    })
  }

  runTests()
})
