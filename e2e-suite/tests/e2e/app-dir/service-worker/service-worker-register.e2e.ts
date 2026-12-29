// Ported from test/e2e/app-dir/service-worker/service-worker-register.test.ts
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isTurbopack, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { element } from '../element.util.ts'

const source = 'test/e2e/app-dir/service-worker/service-worker-register.test.ts'

// Compiling `navigator.serviceWorker.register(new URL(...))` is a Turbopack-only feature.
const skip = !isTurbopack && 'Turbopack only'

// The same behavior is exercised with and without a `basePath`: the worker is served under the
// base path and both its script URL and registration scope are prefixed with it.
function runTests(next: NextApp, basePath: string) {
  const home = basePath || '/'
  const swUrl = `${basePath}/_next/static/service-worker/sw.js`

  test('registers the service worker and controls the page', async ({ browser }) => {
    await openPage(browser, next, home)

    await expect(await element(browser, '#sw-controller')).toHaveText('controlled', {
      timeout: 3_000,
    })

    // The worker is served under `/_next/static/service-worker/` but registers at a broader scope:
    // the codegen pins `{ scope }` and the response carries `Service-Worker-Allowed`.
    const scope = await (await element(browser, '#sw-scope')).textContent()
    expect(new URL(scope!).pathname).toBe(home)

    // A single service worker per scope is served at a fixed URL under the static folder.
    const script = await (await element(browser, '#sw-script')).textContent()
    expect(script).toBe(swUrl)
  })

  test('serves the worker chunk as a revalidated, mutable asset', async ({ browser }) => {
    await openPage(browser, next, home)
    await expect(await element(browser, '#sw-script')).toHaveText(swUrl, { timeout: 3_000 })

    const res = await fetch(next.url + swUrl)
    expect(res.status).toBe(200)
    // Stable URL across builds: it must be served as a mutable asset (never
    // immutable) that is revalidated on every use, so a new worker ships
    // immediately rather than being pinned by a long-lived cache entry.
    const cacheControl = res.headers.get('cache-control')
    expect(cacheControl).not.toContain('immutable')
    expect(cacheControl).toContain('max-age=0')

    // It registers at a broader scope than its own directory, so the response must
    // carry `Service-Worker-Allowed` or the browser rejects the registration.
    expect(res.headers.get('service-worker-allowed')).toBe(home)

    // Revalidated on every use, so it must ship an ETag to turn those
    // revalidations into cheap 304s instead of re-downloading the worker body.
    const etag = res.headers.get('etag')
    expect(etag).toBeTruthy()

    // A conditional re-fetch with the ETag returns 304 Not Modified (no body),
    // confirming we don't over-fetch an unchanged worker.
    const conditional = await fetch(next.url + swUrl, {
      headers: { 'If-None-Match': etag! },
      // undici injects Cache-Control: no-cache into requests with
      // conditional headers, which would defeat the etag freshness check.
      cache: 'force-cache',
    })
    expect(conditional.status).toBe(304)
  })

  test('preserves the options object passed to register()', async ({ browser }) => {
    // The codegen pins `{ scope }` but must merge it into the user's options rather than
    // replacing them, or options like `updateViaCache` / `type: 'module'` are silently dropped.
    // `registration.updateViaCache` reflects the passed option, so it reads back `'none'` only if
    // the user's options survived codegen (the default is `'imports'`).
    await openPage(browser, next, home)
    await expect(await element(browser, '#sw-controller')).toHaveText('controlled', {
      timeout: 3_000,
    })

    await expect(await element(browser, '#sw-update-via-cache')).toHaveText('none')
  })

  test('intercepts fetches within scope', async ({ browser }) => {
    await openPage(browser, next, home)

    await expect(await element(browser, '#sw-controller')).toHaveText('controlled', {
      timeout: 3_000,
    })

    await (await element(browser, 'button')).click()

    await expect(await element(browser, '#fetch-result')).toHaveText('intercepted-by-sw', {
      timeout: 3_000,
    })
  })

  test(
    'does not emit raw service worker source files to static output',
    { skip: forceGate('start') },
    () => {
      const staticDir = join(next.testDir, next.distDir, 'static')
      const staticFiles = readdirSync(staticDir, {
        recursive: true,
        encoding: 'utf8',
      })
      expect(staticFiles.filter((file) => file.endsWith('.ts'))).toEqual([])

      const mediaDir = join(staticDir, 'media')
      if (existsSync(mediaDir)) {
        const mediaFiles = readdirSync(mediaDir, {
          recursive: true,
          encoding: 'utf8',
        })
        expect(mediaFiles.filter((file) => /\.(?:[cm]?[jt]s|[jt]sx)$/.test(file))).toEqual([])
      }
    }
  )
}

test.describe('app dir - service worker register', { skip }, () => {
  const next = createNextApp({ source })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  runTests(next, '')
})

test.describe('app dir - service worker register (basePath)', { skip }, () => {
  const next = createNextApp({
    source,
    setup: {
      nextConfig: {
        basePath: '/base',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  runTests(next, '/base')
})
