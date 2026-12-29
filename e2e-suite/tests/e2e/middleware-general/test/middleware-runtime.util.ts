import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { evaluate, pageHTML, waitForElement } from '../../browser-wrapper.util.ts'
import { readText, retry } from '../../element-reads.util.ts'

// Ported from test/e2e/middleware-general/test/middleware-runtime-tests.ts

const urlsError = 'Please use only absolute URLs'
const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'
const isNextStart = process.env.NEXT_TEST_MODE === 'start'

// The source passes these functions in `nextConfig`, which JSON cannot carry.
const nextConfig = (i18n: boolean) => `module.exports = {
  experimental: {
    webpackBuildWorker: true,
  },${
    i18n
      ? `
  i18n: {
    locales: ['en', 'fr', 'nl'],
    defaultLocale: 'en',
  },`
      : ''
  }
  async redirects() {
    return [
      {
        source: '/redirect-1',
        destination: '/somewhere/else',
        permanent: false,
      },
    ]
  },
  async rewrites() {
    return [
      {
        source: '/rewrite-1',
        destination: '/ssr-page?from=config',
      },
      {
        source: '/rewrite-2',
        destination: '/about/a?from=next-config',
      },
      {
        source: '/sha',
        destination: '/shallow',
      },
      {
        source: '/rewrite-3',
        destination: '/blog/middleware-rewrite?hello=config',
      },
    ]
  },
}
`

interface Options {
  source: string
  i18n: boolean
  /** `process.env.TEST_NODE_MIDDLEWARE` of the source. */
  isNodeMiddleware?: boolean
}

export function registerMiddlewareRuntimeTests({
  source,
  i18n,
  isNodeMiddleware = false,
}: Options) {
  test.describe('Middleware Runtime', () => {
    test.describe(i18n ? 'with i18n' : 'without i18n', () => {
      const next = createNextApp({
        source,
        hostEnv: isNodeMiddleware ? { TEST_NODE_MIDDLEWARE: 'true' } : undefined,
        setup: {
          files: {
            'middleware.js': fileRef(
              isNodeMiddleware ? '../app/middleware-node.js' : '../app/middleware.js'
            ),
            lib: fileRef('../app/lib'),
            pages: fileRef('../app/pages'),
            'shared-package': fileRef('../app/node_modules/shared-package'),
            'next.config.js': nextConfig(i18n),
          },
          packageJson: {
            scripts: {
              setup: `cp -r ./shared-package ./node_modules`,
              build: 'pnpm run setup && next build',
              dev: 'pnpm run setup && next dev',
              start: 'next start',
            },
          },
          startCommand: isNextDev ? 'pnpm dev' : 'pnpm start',
          buildCommand: 'pnpm build',
          env: {
            ANOTHER_MIDDLEWARE_TEST: 'asdf2',
            STRING_ENV_VAR: 'asdf3',
            MIDDLEWARE_TEST: 'asdf',
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should not treat as _next/data request with just header', async () => {
        const res = await fetch(next.url + '/redirect-to-somewhere', {
          redirect: 'manual',
          headers: {
            'x-nextjs-data': '1',
          },
        })

        expect(res.status).toBe(307)
        expect(res.headers.get('Location')).toContain('/somewhere')
        expect(res.headers.get('x-nextjs-redirect')).toBe(null)
      })

      if (isNodeMiddleware) {
        test('should be able to use node builtins with node runtime', async () => {
          const res = await fetch(next.url + '/test-node-fs')
          expect(res.status).toBe(200)

          const body = await res.json()
          expect(body.dependencies || body.devDependencies).toBeTruthy()
        })

        if (isNextStart) {
          test('should have added middleware in functions manifest', async () => {
            const { functions } = await next.call<any>(
              'readJSON',
              '.next/server/functions-config-manifest.json'
            )

            expect(functions['/_middleware']).toEqual({
              runtime: 'nodejs',
              matchers: [
                {
                  regexp: '^.*$',
                  originalSource: '/:path*',
                },
              ],
            })
          })
        }
      }

      test('should handle 404 on fallback: false route correctly', async () => {
        const res = await fetch(next.url + '/ssg-fallback-false/first')
        expect(res.status).toBe(200)
        expect(await res.text()).toContain('blog')

        const res2 = await fetch(next.url + '/ssg-fallback-false/non-existent')
        expect(res2.status).toBe(404)
      })

      test('should work with notFound: true correctly', async ({ browser }) => {
        await openPage(browser, next, '/ssr-page')
        await evaluate(browser, 'window.next.router.push("/ssg/not-found-1")')

        await expect
          .poll(() => pageHTML(browser), { timeout: 30_000 })
          .toMatch(/This page could not be found/)

        await browser.reload()
        await expect
          .poll(() => pageHTML(browser), { timeout: 30_000 })
          .toMatch(/This page could not be found/)
      })

      test('should be able to rewrite on _next/static/chunks/pages/ 404', async () => {
        const res = await fetch(next.url + '/_next/static/chunks/pages/_app-non-existent.js')

        expect(res.status).toBe(200)
        expect(await res.text()).toContain('Example Domain')
      })

      if (isNextDev) {
        test('refreshes the page when middleware changes ', async ({ browser }) => {
          await openPage(browser, next, `/about`)
          await browser.evaluate('window.didrefresh = "hello"')
          const text = await readText(browser, 'h1')
          expect(text).toEqual('AboutA')

          const middlewarePath = path.join(next.testDir, 'middleware.js')
          const originalContent = readFileSync(middlewarePath, 'utf-8')
          const editedContent = originalContent.replace('/about/a', '/about/b')

          try {
            writeFileSync(middlewarePath, editedContent)
            await retry(async () => {
              const textb = await readText(browser, 'h1')
              expect(textb).toEqual('AboutB')
            })
            expect(await browser.evaluate('window.itdidnotrefresh ?? null')).not.toBe('hello')
          } finally {
            writeFileSync(middlewarePath, originalContent)
          }
        })

        test('should only contain middleware route in dev middleware manifest', async () => {
          const res = await fetch(
            next.url + `/_next/static/${await next.get('buildId')}/_devMiddlewareManifest.json`
          )
          const matchers = await res.json()
          expect(matchers).toEqual([{ regexp: '^/.*$', originalSource: '/:path*' }])
        })
      }

      if (isNextStart && !isNodeMiddleware) {
        test('should have valid middleware field in manifest', async () => {
          const manifest = await next.call<any>('readJSON', '.next/server/middleware-manifest.json')
          const middlewareWithoutEnvs = {
            ...manifest.middleware['/'],
          }
          const envs = {
            ...middlewareWithoutEnvs.env,
          }
          delete middlewareWithoutEnvs.env
          expect(middlewareWithoutEnvs).toMatchObject({
            name: 'middleware',
            page: '/',
            matchers: [{ regexp: '^/.*$', originalSource: '/:path*' }],
            wasm: [],
            assets: [],
            regions: 'auto',
          })
          expect(Array.isArray(middlewareWithoutEnvs.files)).toBe(true)
          expect(middlewareWithoutEnvs.entrypoint).toMatch(/^server\/.+\.(?:js|mjs|cjs)$/)
          expect(middlewareWithoutEnvs.files).toContain(middlewareWithoutEnvs.entrypoint)
          expect(Object.keys(envs).sort()).toEqual([
            'NEXT_SERVER_ACTIONS_ENCRYPTION_KEY',
            '__NEXT_BUILD_ID',
            '__NEXT_PREVIEW_MODE_ENCRYPTION_KEY',
            '__NEXT_PREVIEW_MODE_ID',
            '__NEXT_PREVIEW_MODE_SIGNING_KEY',
          ])
        })

        test('should have the custom config in the manifest', async () => {
          const manifest = await next.call<any>('readJSON', '.next/server/middleware-manifest.json')

          expect(manifest.functions['/api/edge-search-params']).toHaveProperty('regions', 'auto')
        })

        test('should have correct files in manifest', async () => {
          const manifest = await next.call<any>('readJSON', '.next/server/middleware-manifest.json')
          for (const key of Object.keys(manifest.middleware)) {
            const middleware = manifest.middleware[key]
            expect(middleware.entrypoint).toMatch(/^server\/.+\.(?:js|mjs|cjs)$/)
            expect(middleware.files).toContain(middleware.entrypoint)

            expect(
              middleware.files.filter((file: string) => file.includes('static/chunks/'))
            ).toEqual([])
          }
        })

        test('should not run middleware for on-demand revalidate', async () => {
          const bypassToken = (await next.call<any>('readJSON', '.next/server/preview-props.json'))
            .previewModeId

          const res = await fetch(next.url + '/ssg/first', {
            headers: {
              'x-prerender-revalidate': bypassToken,
            },
          })
          expect(res.status).toBe(200)
          expect(res.headers.get('x-middleware')).toBeFalsy()
          expect(res.headers.get('x-nextjs-cache')).toBe('REVALIDATED')
        })
      }

      test('passes search params with rewrites', async () => {
        const response = await fetch(next.url + `/api/edge-search-params?a=b`)
        expect(await response.json()).toMatchObject({
          a: 'b',
          // included from middleware
          foo: 'bar',
        })
      })

      test('should have init header for NextResponse.redirect', async () => {
        const res = await fetch(next.url + '/redirect-to-somewhere', {
          redirect: 'manual',
        })
        expect(res.status).toBe(307)
        expect(new URL(res.headers.get('location')!, 'http://n').pathname).toBe('/somewhere')
        expect(res.headers.get('x-redirect-header')).toBe('hi')
      })

      test('should have correct query values for rewrite to ssg page', async ({ browser }) => {
        await openPage(browser, next, '/to-ssg', {
          waitHydration: false,
        })
        const requests: string[] = []

        livePage().on('request', (req) => {
          if (req.method() === 'HEAD') {
            requests.push(req.url())
          }
        })
        await browser.evaluate('window.beforeNav = 1')

        await expect
          .poll(
            async () => {
              const didReq = await browser.evaluate('next.router.isReady')
              return didReq ||
                requests.some((req) => new URL(req, 'http://n').pathname.endsWith('/to-ssg.json'))
                ? 'found'
                : JSON.stringify(requests)
            },
            { timeout: 30_000 }
          )
          .toBe('found')

        await expect.poll(() => pageHTML(browser), { timeout: 30_000 }).toMatch(/"slug":"hello"/)

        await expect.poll(() => readText(browser, 'body'), { timeout: 30_000 }).toMatch(/\/to-ssg/)

        expect(JSON.parse(await readText(browser, '#query'))).toEqual({
          from: 'middleware',
          slug: 'hello',
        })
        expect(JSON.parse(await readText(browser, '#props')).params).toEqual({
          slug: 'hello',
        })
        expect(await readText(browser, '#pathname')).toBe('/ssg/[slug]')
        expect(await readText(browser, '#as-path')).toBe('/to-ssg')
      })

      test('should have correct dynamic route params on client-transition to dynamic route', async ({
        browser,
      }) => {
        await openPage(browser, next, '/404')
        await expect
          .poll(() => browser.evaluate('next.router.isReady ? "yes" : "nope"'), { timeout: 30_000 })
          .toBe('yes')
        await browser.evaluate('window.beforeNav = 1')
        await evaluate(browser, 'window.next.router.push("/blog/first")')
        await waitForElement(browser, '#blog')

        expect(JSON.parse(await readText(browser, '#query'))).toEqual({
          slug: 'first',
        })
        expect(JSON.parse(await readText(browser, '#props')).params).toEqual({
          slug: 'first',
        })
        expect(await readText(browser, '#pathname')).toBe('/blog/[slug]')
        expect(await readText(browser, '#as-path')).toBe('/blog/first')

        await evaluate(browser, 'window.next.router.push("/blog/second")')
        await expect
          .poll(() => readText(browser, 'body'), { timeout: 30_000 })
          .toMatch(/"slug":"second"/)

        expect(JSON.parse(await readText(browser, '#query'))).toEqual({
          slug: 'second',
        })
        expect(JSON.parse(await readText(browser, '#props')).params).toEqual({
          slug: 'second',
        })
        expect(await readText(browser, '#pathname')).toBe('/blog/[slug]')
        expect(await readText(browser, '#as-path')).toBe('/blog/second')
      })

      test('should have correct dynamic route params for middleware rewrite to dynamic route', async ({
        browser,
      }) => {
        await openPage(browser, next, '/404')
        await expect
          .poll(() => browser.evaluate('next.router.isReady ? "yes" : "no"'), { timeout: 30_000 })
          .toBe('yes')
        await browser.evaluate('window.beforeNav = 1')
        await evaluate(browser, 'window.next.router.push("/rewrite-to-dynamic")')
        await waitForElement(browser, '#blog')

        expect(JSON.parse(await readText(browser, '#query'))).toEqual({
          slug: 'from-middleware',
          some: 'middleware',
        })
        expect(JSON.parse(await readText(browser, '#props')).params).toEqual({
          slug: 'from-middleware',
        })
        expect(await readText(browser, '#pathname')).toBe('/blog/[slug]')
        expect(await readText(browser, '#as-path')).toBe('/rewrite-to-dynamic')
      })

      test('should have correct route params for chained rewrite from middleware to config rewrite', async ({
        browser,
      }) => {
        await openPage(browser, next, '/404')
        await expect
          .poll(() => browser.evaluate('next.router.isReady ? "yes" : "no"'), { timeout: 30_000 })
          .toBe('yes')
        await browser.evaluate('window.beforeNav = 1')
        await evaluate(browser, 'window.next.router.push("/rewrite-to-config-rewrite")')
        await waitForElement(browser, '#blog')

        expect(JSON.parse(await readText(browser, '#query'))).toEqual({
          slug: 'middleware-rewrite',
          hello: 'config',
          some: 'middleware',
        })
        expect(JSON.parse(await readText(browser, '#props')).params).toEqual({
          slug: 'middleware-rewrite',
        })
        expect(await readText(browser, '#pathname')).toBe('/blog/[slug]')
        expect(await readText(browser, '#as-path')).toBe('/rewrite-to-config-rewrite')
      })

      test('should have correct route params for rewrite from config dynamic route', async ({
        browser,
      }) => {
        await openPage(browser, next, '/404')
        await browser.evaluate('window.beforeNav = 1')
        await evaluate(browser, 'window.next.router.push("/rewrite-3")')
        await waitForElement(browser, '#blog')

        expect(JSON.parse(await readText(browser, '#query'))).toEqual({
          slug: 'middleware-rewrite',
          hello: 'config',
        })
        expect(JSON.parse(await readText(browser, '#props')).params).toEqual({
          slug: 'middleware-rewrite',
        })
        expect(await readText(browser, '#pathname')).toBe('/blog/[slug]')
        expect(await readText(browser, '#as-path')).toBe('/rewrite-3')
      })

      test('should have correct route params for rewrite from config non-dynamic route', async ({
        browser,
      }) => {
        await openPage(browser, next, '/404')
        await expect
          .poll(() => browser.evaluate('next.router.isReady ? "yes" : "nope"'), { timeout: 30_000 })
          .toBe('yes')
        await browser.evaluate('window.beforeNav = 1')
        await evaluate(browser, 'window.next.router.push("/rewrite-1")')

        await expect.poll(() => pageHTML(browser), { timeout: 30_000 }).toMatch(/Hello World/)

        expect(await browser.evaluate('window.next.router.query')).toEqual({
          from: 'config',
        })
      })

      test('should redirect the same for direct visit and client-transition', async ({
        browser,
      }) => {
        const res = await fetch(next.url + `/redirect-1`, {
          redirect: 'manual',
        })
        expect(res.status).toBe(307)
        expect(new URL(res.headers.get('location')!, 'http://n').pathname).toBe('/somewhere/else')

        await openPage(browser, next, `/`)
        await evaluate(browser, `next.router.push('/redirect-1')`)
        await expect
          .poll(
            async () => {
              const pathname = await browser.evaluate('location.pathname')
              return pathname === '/somewhere/else' ? 'success' : pathname
            },
            { timeout: 30_000 }
          )
          .toBe('success')
      })

      test('should rewrite the same for direct visit and client-transition', async ({
        browser,
      }) => {
        const res = await fetch(next.url + `/rewrite-1`)
        expect(res.status).toBe(200)
        expect(await res.text()).toContain('Hello World')

        await openPage(browser, next, `/404`)
        await expect
          .poll(() => browser.evaluate('next.router.isReady ? "yes" : "nope"'), { timeout: 30_000 })
          .toBe('yes')
        await browser.evaluate('window.beforeNav = 1')
        await evaluate(browser, `next.router.push('/rewrite-1')`)
        await expect
          .poll(
            async () => {
              const content = await pageHTML(browser)
              return content.includes('Hello World') ? 'success' : content
            },
            { timeout: 30_000 }
          )
          .toBe('success')
        expect(await browser.evaluate('window.beforeNav')).toBe(1)
      })

      test('should rewrite correctly for non-SSG/SSP page', async ({ browser }) => {
        const res = await fetch(next.url + `/rewrite-2`)
        expect(res.status).toBe(200)
        expect(await res.text()).toContain('AboutA')

        await openPage(browser, next, `/404`)
        await evaluate(browser, `next.router.push('/rewrite-2')`)
        await expect
          .poll(
            async () => {
              const content = await pageHTML(browser)
              return content.includes('AboutA') ? 'success' : content
            },
            { timeout: 30_000 }
          )
          .toBe('success')
      })

      test('should respond with 400 on decode failure', async () => {
        const res = await fetch(next.url + `/%2`)
        expect(res.status).toBe(400)

        if (isNextStart) {
          expect(await res.text()).toContain('Bad Request')
        }
      })

      if (!isNextDeploy) {
        // user agent differs on Vercel
        test('should set fetch user agent correctly', async () => {
          const res = await fetch(next.url + `/fetch-user-agent-default`)

          expect(readMiddlewareJSON(res).headers['user-agent']).toBe(
            isNodeMiddleware ? 'node' : 'Next.js Middleware'
          )

          const res2 = await fetch(next.url + `/fetch-user-agent-crypto`)
          expect(readMiddlewareJSON(res2).headers['user-agent']).toBe('custom-agent')
        })
      }

      test('allows to access env variables', async () => {
        const res = await fetch(next.url + `/global`)
        const json = readMiddlewareJSON(res)

        for (const [key, value] of Object.entries({
          ANOTHER_MIDDLEWARE_TEST: 'asdf2',
          STRING_ENV_VAR: 'asdf3',
          MIDDLEWARE_TEST: 'asdf',
          ...(isNextDeploy
            ? {}
            : {
                NEXT_RUNTIME: isNodeMiddleware ? 'nodejs' : 'edge',
              }),
        })) {
          expect(json.process.env[key]).toBe(value)
        }
      })

      test(`should contain \`globalThis\``, async () => {
        const res = await fetch(next.url + '/globalthis')
        expect(readMiddlewareJSON(res).length > 0).toBe(true)
      })

      test(`should contain crypto APIs`, async () => {
        const res = await fetch(next.url + '/webcrypto')
        expect('error' in readMiddlewareJSON(res)).toBe(false)
      })

      if (!isNextDeploy) {
        test(`should accept a URL instance for fetch`, async () => {
          const response = await fetch(next.url + '/fetch-url')
          // TODO: why is an error expected here if it should work?
          const { error } = readMiddlewareJSON(response)
          expect(error).toBeTruthy()
          expect(error.message).not.toContain("Failed to construct 'URL'")
        })
      }

      test(`should allow to abort a fetch request`, async () => {
        const response = await fetch(next.url + '/abort-controller')
        const payload = readMiddlewareJSON(response)
        expect('error' in payload).toBe(true)
        expect(payload.error.name).toBe('AbortError')
        // AbortError messages differ depending on the runtime
        expect(payload.error.message).toMatch(/(This|The) operation was aborted/)
      })

      test(`should validate & parse request url from any route`, async () => {
        const res = await fetch(next.url + `/static`)

        expect(res.headers.get('req-url-basepath')).toBeFalsy()
        expect(res.headers.get('req-url-pathname')).toBe('/static')

        if (!isNodeMiddleware) {
          const { pathname, params } = JSON.parse(res.headers.get('req-url-params')!)
          expect(pathname).toBe(undefined)
          expect(params).toEqual(undefined)
        }

        expect(res.headers.get('req-url-query')).not.toBe('bar')
      })

      if (i18n) {
        test(`should validate & parse request url from a dynamic route with params`, async () => {
          const res = await fetch(next.url + `/fr/1`)

          expect(res.headers.get('req-url-basepath')).toBeFalsy()
          expect(res.headers.get('req-url-pathname')).toBe('/1')

          if (!isNodeMiddleware) {
            const { pathname, params } = JSON.parse(res.headers.get('req-url-params')!)
            expect(pathname).toBe('/:locale/:id')
            expect(params).toEqual({ locale: 'fr', id: '1' })
          }

          expect(res.headers.get('req-url-query')).not.toBe('bar')
          expect(res.headers.get('req-url-locale')).toBe('fr')
        })

        test(`should validate & parse request url from a dynamic route with params and no query`, async () => {
          const res = await fetch(next.url + `/fr/abc123`)
          expect(res.headers.get('req-url-basepath')).toBeFalsy()

          if (!isNodeMiddleware) {
            const { pathname, params } = JSON.parse(res.headers.get('req-url-params')!)
            expect(pathname).toBe('/:locale/:id')
            expect(params).toEqual({ locale: 'fr', id: 'abc123' })
          }

          expect(res.headers.get('req-url-query')).not.toBe('bar')
          expect(res.headers.get('req-url-locale')).toBe('fr')
        })
      }

      test(`should validate & parse request url from a dynamic route with params and query`, async () => {
        const res = await fetch(next.url + `/abc123?foo=bar`)
        expect(res.headers.get('req-url-basepath')).toBeFalsy()

        if (!isNodeMiddleware) {
          const { pathname, params } = JSON.parse(res.headers.get('req-url-params')!)

          expect(pathname).toBe('/:id')
          expect(params).toEqual({ id: 'abc123' })
        }

        expect(res.headers.get('req-url-query')).toBe('bar')

        if (i18n) {
          expect(res.headers.get('req-url-locale')).toBe('en')
        }
      })

      test('should throw when using URL with a relative URL', async () => {
        const res = await fetch(next.url + `/url/relative-url`)
        expect(readMiddlewareError(res)).toMatch(/Invalid URL|cannot be parsed as a URL/)
      })

      test('should throw when using NextRequest with a relative URL', async () => {
        const response = await fetch(next.url + `/url/relative-next-request`)
        expect(readMiddlewareError(response)).toContain(urlsError)
      })

      if (!isNextDeploy) {
        // these errors differ on Vercel
        test('should throw when using Request with a relative URL', async () => {
          const response = await fetch(next.url + `/url/relative-request`)
          expect(readMiddlewareError(response)).toContain(
            isNodeMiddleware ? 'Failed to parse URL from' : urlsError
          )
        })

        test('should warn when using Response.redirect with a relative URL', async () => {
          const response = await fetch(next.url + `/url/relative-redirect`)
          expect(readMiddlewareError(response)).toContain(
            isNodeMiddleware ? 'Failed to parse URL from' : urlsError
          )
        })
      }

      test('should warn when using NextResponse.redirect with a relative URL', async () => {
        const response = await fetch(next.url + `/url/relative-next-redirect`)
        expect(readMiddlewareError(response)).toContain(urlsError)
      })

      test('should throw when using NextResponse.rewrite with a relative URL', async () => {
        const response = await fetch(next.url + `/url/relative-next-rewrite`)
        expect(readMiddlewareError(response)).toContain(urlsError)
      })

      test('should trigger middleware for data requests', async ({ browser }) => {
        await openPage(browser, next, `/ssr-page`)
        const text = await readText(browser, 'h1')
        expect(text).toEqual('Bye Cruel World')
        const res = await fetch(
          next.url + `/_next/data/${await next.get('buildId')}${i18n ? '/en' : ''}/ssr-page.json`
        )
        const json = await res.json()
        expect(json.pageProps.message).toEqual('Bye Cruel World')
      })

      test('should normalize data requests into page requests', async () => {
        const res = await fetch(
          next.url + `/_next/data/${await next.get('buildId')}${i18n ? '/en' : ''}/send-url.json`
        )
        expect(res.headers.get('req-url-path')).toEqual('/send-url')

        if (i18n) {
          expect(res.headers.get('req-url-pathname')).toEqual('/send-url')
          expect(res.headers.get('req-url-locale')).toEqual('en')

          const defaultLocaleRes = await fetch(
            next.url + `/_next/data/${await next.get('buildId')}/send-url.json`
          )
          expect(defaultLocaleRes.headers.get('req-url-path')).toEqual('/send-url')
          expect(defaultLocaleRes.headers.get('req-url-pathname')).toEqual('/send-url')
          expect(defaultLocaleRes.headers.get('req-url-locale')).toEqual('en')
        }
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
        const res = await fetch(next.url + `/ssr-page`)
        const dataRes = await fetch(
          next.url + `/_next/data/${await next.get('buildId')}${i18n ? '/en' : ''}/ssr-page.json`,
          { headers: { 'x-nextjs-data': '1' } }
        )
        const json = await dataRes.json()
        expect(json.pageProps.message).toEqual('Bye Cruel World')
        expect(res.headers.get('x-nextjs-matched-path')).toBeNull()
        expect(dataRes.headers.get('x-nextjs-matched-path')).toEqual(
          `${i18n ? '/en' : ''}/ssr-page-2`
        )

        if (i18n) {
          const defaultLocaleDataRes = await fetch(
            next.url + `/_next/data/${await next.get('buildId')}/ssr-page.json`
          )
          const defaultLocaleJson = await defaultLocaleDataRes.json()
          expect(defaultLocaleJson.pageProps.message).toEqual('Bye Cruel World')
          expect(defaultLocaleDataRes.headers.get('x-nextjs-matched-path')).toBe('/en/ssr-page-2')
        }
      })

      test(`hard-navigates when the data request failed`, async ({ browser }) => {
        await openPage(browser, next, `/error`)
        await browser.evaluate('window.__SAME_PAGE = true')
        await browser.locator('#throw-on-data').click()
        await waitForElement(browser, '.refreshed')
        expect(await browser.evaluate('window.__SAME_PAGE ?? null')).toBeNull()
      })

      test('allows shallow linking with middleware', async ({ browser }) => {
        await openPage(browser, next, '/sha')
        const getMessageContents = () => readText(browser, '#message-contents')
        const ssrMessage = await getMessageContents()
        const requests: string[] = []

        livePage().on('request', (x) => {
          requests.push(x.url())
        })

        await browser.locator('#deep-link').click()
        await waitForElement(browser, '[data-query-hello="goodbye"]')
        const deepLinkMessage = await getMessageContents()
        expect(deepLinkMessage).not.toEqual(ssrMessage)

        // Changing the route with a shallow link should not cause a server request
        await browser.locator('#shallow-link').click()
        await waitForElement(browser, '[data-query-hello="world"]')
        expect(await getMessageContents()).toEqual(deepLinkMessage)

        // Check that no server requests were made to ?hello=world,
        // as it's a shallow request.
        expect(requests.filter((req) => req.includes('_next/data'))).toEqual([
          `${next.url}/_next/data/${await next.get('buildId')}${i18n ? '/en' : ''}/sha.json?hello=goodbye`,
        ])
      })
    })
  })
}

function readMiddlewareJSON(response: Response) {
  return JSON.parse(response.headers.get('data')!)
}

function readMiddlewareError(response: Response) {
  return response.headers.get('error')
}
