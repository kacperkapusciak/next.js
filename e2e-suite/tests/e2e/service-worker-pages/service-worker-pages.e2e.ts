// Ported from test/e2e/service-worker-pages/service-worker-pages.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe(
  'pages dir - service worker register',
  {
    skip: process.env.IS_TURBOPACK_TEST
      ? false
      : 'Compiling `navigator.serviceWorker.register(new URL(...))` is a Turbopack-only feature',
  },
  () => {
    const next = createNextApp({
      source: 'test/e2e/service-worker-pages/service-worker-pages.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('registers the service worker and controls the page at scope "/"', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')

      await expect(browser.locator('#sw-controller')).toHaveText('controlled', {
        timeout: 3000,
      })

      const scope = (await browser.locator('#sw-scope').textContent())!
      expect(new URL(scope).pathname).toBe('/')

      await expect(browser.locator('#sw-script')).toHaveText(
        '/_next/static/service-worker/sw.js'
      )
    })

    test('serves the worker chunk as a revalidated, mutable asset', async () => {
      const res = await fetch(next.url + '/_next/static/service-worker/sw.js')
      expect(res.status).toBe(200)
      const cacheControl = res.headers.get('cache-control')
      expect(cacheControl).not.toContain('immutable')
      expect(cacheControl).toContain('max-age=0')
      expect(res.headers.get('service-worker-allowed')).toBe('/')
    })

    test('intercepts fetches within scope', async ({ browser }) => {
      await openPage(browser, next, '/')

      await expect(browser.locator('#sw-controller')).toHaveText('controlled', {
        timeout: 3000,
      })

      await browser.locator('button').first().click()

      await expect(browser.locator('#fetch-result')).toHaveText('intercepted-by-sw', {
        timeout: 3000,
      })
    })
  }
)
