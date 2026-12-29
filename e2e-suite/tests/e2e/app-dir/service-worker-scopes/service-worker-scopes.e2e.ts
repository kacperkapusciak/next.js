// Ported from test/e2e/app-dir/service-worker-scopes/service-worker-scopes.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// Compiling `navigator.serviceWorker.register(new URL(...))` is a Turbopack-only feature.
test.describe(
  'app dir - service worker (one worker per scope)',
  { skip: process.env.IS_TURBOPACK_TEST ? false : 'Turbopack-only feature' },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/service-worker-scopes/service-worker-scopes.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('serves one worker per scope at scope-derived file names', async ({ browser }) => {
      await openPage(browser, next, '/')

      await expect(browser.locator('#root-scope')).toHaveText('/', { timeout: 3000 })
      await expect(browser.locator('#offline-scope')).toHaveText('/offline/mode', {
        timeout: 3000,
      })

      // The root scope "/" is served unhashed at /_next/static/service-worker/sw.js. Both workers
      // are served as mutable, always-revalidated assets (never immutable).
      const root = await fetch(next.url + '/_next/static/service-worker/sw.js')
      expect(root.status).toBe(200)
      expect(root.headers.get('cache-control')).toContain('max-age=0')
      expect(root.headers.get('cache-control')).not.toContain('immutable')

      // scope "/offline/mode" -> a distinct, scope-derived file name. The slug is
      // lossy, so a hash of the scope is appended to keep file names unique.
      await expect(browser.locator('#offline-script')).toHaveText(
        /^\/_next\/static\/service-worker\/sw-offline-mode-[0-9a-f]+\.js$/,
        { timeout: 3000 }
      )
      const offlineScript = await browser.locator('#offline-script').textContent()

      const offline = await fetch(next.url + offlineScript)
      expect(offline.status).toBe(200)
      expect(offline.headers.get('cache-control')).toContain('max-age=0')
      expect(offline.headers.get('cache-control')).not.toContain('immutable')
    })
  }
)
