import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { fetchViaRawHttp } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

// Ported from test/e2e/middleware-custom-matchers/test/index.test.ts

interface Options {
  source: string
  /** `process.env.TEST_NODE_MIDDLEWARE` of the source. */
  isNodeMiddleware: boolean
}

export function registerMiddlewareCustomMatchers({ source, isNodeMiddleware }: Options) {
  // TODO(deploy-test-completion): Re-enable this suite for deployed Node.js middleware.
  // No deploy-specific incompatibility is documented.
  test.describe(
    'Middleware custom matchers',
    { skip: forceGate(isNodeMiddleware ? '!deploy' : '!deploy || !nodeMiddleware') },
    () => {
      const next = createNextApp({
        source,
        hostEnv: isNodeMiddleware ? { TEST_NODE_MIDDLEWARE: 'true' } : undefined,
        setup: {
          files: fileRef('../app'),
          overrideFiles: isNodeMiddleware
            ? { 'middleware.js': fileRef('../app/middleware-node.js') }
            : {},
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should match missing header correctly', async () => {
        const res = await fetch(next.url + '/missing-match-1')
        expect(res.headers.get('x-from-middleware')).toBeDefined()

        const res2 = await fetch(next.url + '/missing-match-1', {
          headers: {
            hello: 'world',
          },
        })
        expect(res2.headers.get('x-from-middleware')).toBeFalsy()

        const res3 = await fetch(next.url + '/')
        expect(res3.headers.get('x-from-middleware')).toBeDefined()

        const res4 = await fetch(next.url + '/', {
          headers: {
            purpose: 'prefetch',
          },
        })
        expect(res4.headers.get('x-from-middleware')).toBeFalsy()
      })

      test('should match missing query correctly', async () => {
        const res = await fetch(next.url + '/missing-match-2')
        expect(res.headers.get('x-from-middleware')).toBeDefined()

        const res2 = await fetch(next.url + '/missing-match-2?test=value')
        expect(res2.headers.get('x-from-middleware')).toBeFalsy()
      })

      test('should match source path', async () => {
        const res = await fetch(next.url + '/source-match')
        expect(res.status).toBe(200)
        expect(res.headers.get('x-from-middleware')).toBeDefined()
      })

      test('should match has header', async () => {
        const res = await fetch(next.url + '/has-match-1', {
          headers: {
            'x-my-header': 'hello world!!',
          },
        })
        expect(res.status).toBe(200)
        expect(res.headers.get('x-from-middleware')).toBeDefined()

        const res2 = await fetch(next.url + '/has-match-1')
        expect(res2.status).toBe(404)
      })

      test('should match has query', async () => {
        const res = await fetch(next.url + '/has-match-2?my-query=hellooo')
        expect(res.status).toBe(200)
        expect(res.headers.get('x-from-middleware')).toBeDefined()

        const res2 = await fetch(next.url + '/has-match-2')
        expect(res2.status).toBe(404)
      })

      test('should match has cookie', async () => {
        const res = await fetch(next.url + '/has-match-3', {
          headers: {
            cookie: 'loggedIn=true',
          },
        })
        expect(res.status).toBe(200)
        expect(res.headers.get('x-from-middleware')).toBeDefined()

        const res2 = await fetch(next.url + '/has-match-3', {
          headers: {
            cookie: 'loggedIn=false',
          },
        })
        expect(res2.status).toBe(404)
      })

      // Cannot modify host when testing with a real deployment.
      test('should match has host', { skip: forceGate('!deploy') }, async () => {
        const appPort = await next.get<string>('appPort')
        const res1 = await fetch(next.url + '/has-match-4')
        expect(res1.status).toBe(404)

        const res = await fetchViaRawHttp(appPort, '/has-match-4', {
          headers: {
            host: 'example.com',
          },
        })

        expect(res.status).toBe(200)
        expect(res.headers.get('x-from-middleware')).toBeDefined()

        const res2 = await fetchViaRawHttp(appPort, '/has-match-4', {
          headers: {
            host: 'example.org',
          },
        })
        expect(res2.status).toBe(404)
      })

      test('should match has header value', async () => {
        const res = await fetch(next.url + '/has-match-5', {
          headers: {
            hasParam: 'with-params',
          },
        })
        expect(res.status).toBe(200)
        expect(res.headers.get('x-from-middleware')).toBeDefined()

        const res2 = await fetch(next.url + '/has-match-5', {
          headers: {
            hasParam: 'without-params',
          },
        })
        expect(res2.status).toBe(404)
      })

      // FIXME: Test fails on Vercel deployment for now.
      // See https://linear.app/vercel/issue/EC-160/header-value-set-on-middleware-is-not-propagated-on-client-request-of
      test(
        'should match has query on client routing',
        { skip: forceGate('!deploy') },
        async ({ browser }) => {
          await openPage(browser, next, '/routes')
          await browser.evaluate('window.__TEST_NO_RELOAD = true')
          await browser.locator('#has-match-2').click()
          await expect(browser.locator('#from-middleware')).toHaveText('true')
          const noReload = await browser.evaluate('window.__TEST_NO_RELOAD')
          expect(noReload).toBe(true)
        }
      )

      test('should match has cookie on client routing', async ({ browser }) => {
        await openPage(browser, next, '/routes')
        await browser.setCookies([{ url: next.url, name: 'loggedIn', value: 'true' }])
        await browser.reload()
        await browser.evaluate('window.__TEST_NO_RELOAD = true')
        await browser.locator('#has-match-3').click()
        await expect(browser.locator('#from-middleware')).toHaveText('true')
        const noReload = await browser.evaluate('window.__TEST_NO_RELOAD')
        expect(noReload).toBe(true)
      })
    }
  )
}
