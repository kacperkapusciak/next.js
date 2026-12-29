import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

// Ported from test/e2e/middleware-redirects/test/index.test.ts

interface Options {
  source: string
  /** `process.env.TEST_NODE_MIDDLEWARE` of the source. */
  isNodeMiddleware: boolean
}

export function registerMiddlewareRedirects({ source, isNodeMiddleware }: Options) {
  test.describe('Middleware Redirect', () => {
    const next = createNextApp({
      source,
      hostEnv: isNodeMiddleware ? { TEST_NODE_MIDDLEWARE: 'true' } : undefined,
      setup: {
        files: {
          pages: fileRef('../app/pages'),
          [isNodeMiddleware ? 'proxy.js' : 'middleware.js']: fileRef('../app/middleware.js'),
          'next.config.js': fileRef('../app/next.config.js'),
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())
    function tests() {
      test('should redirect correctly with redirect in next.config.js', async ({ browser }) => {
        await openPage(browser, next, '/')
        // This is a hard navigation, which would destroy an evaluation that waits for it.
        await browser.evaluate('void window.next.router.push("/to-new")')
        await browser.locator('#dynamic').waitFor({ timeout: 10_000 })
        await expect(browser.locator('#dynamic')).toHaveText('Welcome to a /dynamic/[slug]: new')
      })

      test('does not include the locale in redirects by default', async () => {
        const res = await fetch(next.url + `/old-home`, {
          redirect: 'manual',
        })
        expect(res.headers.get('location')?.endsWith('/default/about')).toEqual(false)
      })

      test('should have relative path for same host redirect', async () => {
        const res = await fetch(next.url + '/to?pathname=/another', {
          redirect: 'manual',
        })
        expect(res.status).toBe(302)
        expect(res.headers.get('Location')).toBe('/another')
      })

      test(`should redirect to data urls with data requests and internal redirects`, async () => {
        const res = await fetch(
          next.url + `/_next/data/${await next.get('buildId')}/es/old-home.json?override=internal`,
          { redirect: 'manual', headers: { 'x-nextjs-data': '1' } }
        )

        expect(
          res.headers.get('x-nextjs-redirect')?.endsWith(`/es/new-home?override=internal`)
        ).toEqual(true)
        expect(res.headers.get('location')).toEqual(null)
      })

      test(`should redirect to external urls with data requests and external redirects`, async ({
        browser,
      }) => {
        const res = await fetch(
          next.url + `/_next/data/${await next.get('buildId')}/es/old-home.json?override=external`,
          { redirect: 'manual', headers: { 'x-nextjs-data': '1' } }
        )

        expect(res.headers.get('x-nextjs-redirect')).toEqual('https://example.vercel.sh/')
        expect(res.headers.get('location')).toEqual(null)

        await openPage(browser, next, '/')
        await browser.locator('#old-home-external').click()
        await expect(browser.locator('h1').first()).toHaveText('Example Domain', {
          timeout: 30_000,
        })
      })
    }

    function testsWithLocale(locale = '') {
      const label = locale ? `${locale} ` : ``

      test(`${label}should redirect`, async ({ browser }) => {
        const res = await fetch(next.url + `${locale}/old-home`)
        const html = await res.text()
        const $ = cheerio.load(html)
        await openPage(browser, next, `${locale}/old-home`)
        expect(await browser.evaluate(`window.location.pathname`)).toBe(`${locale}/new-home`)
        expect($('.title').text()).toBe('Welcome to a new page')
      })

      test(`${label}should implement internal redirects`, async ({ browser }) => {
        await openPage(browser, next, `${locale}`)
        await browser.evaluate('window.__SAME_PAGE = true')
        await browser.locator('#old-home').click()
        await browser.locator('#new-home-title').waitFor({ timeout: 10_000 })
        expect(await browser.evaluate('window.__SAME_PAGE')).toBe(true)
        expect(await browser.evaluate(`window.location.pathname`)).toBe(`${locale}/new-home`)
      })

      test(`${label}should redirect cleanly with the original url param`, async ({ browser }) => {
        await openPage(browser, next, `${locale}/blank-page?foo=bar`)
        expect(
          await browser.evaluate(`window.location.href.replace(window.location.origin, '')`)
        ).toBe(`${locale}/new-home`)
      })

      test(`${label}should redirect multiple times`, async ({ browser }) => {
        const res = await fetch(next.url + `${locale}/redirect-me-alot`)
        await openPage(browser, next, `${locale}/redirect-me-alot`)
        expect(await browser.evaluate(`window.location.pathname`)).toBe(`${locale}/new-home`)
        const html = await res.text()
        const $ = cheerio.load(html)
        expect($('.title').text()).toBe('Welcome to a new page')
      })

      test(`${label}should redirect (infinite-loop)`, async () => {
        const error = await fetch(next.url + `${locale}/infinite-loop`).then(
          () => undefined,
          (reason: unknown) => reason
        )
        expect(error).toBeDefined()
      })

      test(`${label}should redirect to api route with locale`, async ({ browser }) => {
        await openPage(browser, next, `${locale}`, { recordLogs: true })
        await browser.locator('#link-to-api-with-locale').click()
        await expect
          .poll(() => browser.evaluate('window.location.pathname'), { timeout: 60_000 })
          .toBe('/api/ok')
        await expect(browser.locator('body').first()).toHaveText('ok', { timeout: 30_000 })
        const logs = await browserLogs(browser)
        const errors = logs
          .filter((x) => x.source === 'error')
          .map((x) => x.message)
          .join('\n')
        expect(errors).not.toContain('Failed to lookup route')
      })

      // A regression test for https://github.com/vercel/next.js/pull/41501
      test(`${label}should redirect with a fragment`, async ({ browser }) => {
        const res = await fetch(next.url + `${locale}/with-fragment`)
        const html = await res.text()
        const $ = cheerio.load(html)
        await openPage(browser, next, `${locale}/with-fragment`)
        expect(await browser.evaluate(`window.location.hash`)).toBe(`#fragment`)
        expect($('.title').text()).toBe('Welcome to a new page')
      })
    }
    tests()
    testsWithLocale()
    testsWithLocale('/fr')
  })
}
