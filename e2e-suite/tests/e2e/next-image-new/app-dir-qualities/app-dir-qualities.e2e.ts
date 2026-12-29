// Ported from test/e2e/next-image-new/app-dir-qualities/app-dir-qualities.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import { getSrc } from '../image.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely inspects local build artifacts that deploy tests do not expose.
test.describe('Image qualities config', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/app-dir-qualities/app-dir-qualities.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should load img when quality is undefined', async ({ browser }) => {
    await openPage(browser, next, '/')
    if (isNextDev) {
      await overlay(browser).waitForNoRedbox()
    }
    const url = await getSrc(browser, next, 'q-undefined')
    const res = await fetch(next.url + url)
    expect(res.status).toEqual(200)
    expect(url).toContain('&q=69')
  })

  test('should load img when quality 42', async ({ browser }) => {
    await openPage(browser, next, '/')
    if (isNextDev) {
      await overlay(browser).waitForNoRedbox()
    }
    const url = await getSrc(browser, next, 'q-42')
    const res = await fetch(next.url + url)
    expect(res.status).toEqual(200)
  })

  test('should load img when quality 69', async ({ browser }) => {
    await openPage(browser, next, '/')
    if (isNextDev) {
      await overlay(browser).waitForNoRedbox()
    }
    const url = await getSrc(browser, next, 'q-69')
    const res = await fetch(next.url + url)
    expect(res.status).toEqual(200)
  })

  test('should load img when quality 88', async ({ browser }) => {
    await openPage(browser, next, '/')
    if (isNextDev) {
      await overlay(browser).waitForNoRedbox()
    }
    const url = await getSrc(browser, next, 'q-88')
    const res = await fetch(next.url + url)
    expect(res.status).toEqual(200)
  })

  test('should coerce quality 100 to closest matching of 88', async ({ browser }) => {
    const page = '/invalid-quality'
    await openPage(browser, next, page)
    if (isNextDev) {
      await overlay(browser).waitForNoRedbox()
    }
    const url = await getSrc(browser, next, 'q-100')
    expect(url).toContain('&q=88')
    const res = await fetch(next.url + url)
    expect(res.status).toBe(200)
  })

  if (!isNextDev) {
    test('should build correct images-manifest.json', async () => {
      const manifest = JSON.parse(await next.call<string>('readFile', '.next/images-manifest.json'))
      expect(manifest).toEqual({
        version: 1,
        images: {
          contentDispositionType: 'attachment',
          contentSecurityPolicy: "script-src 'none'; frame-src 'none'; sandbox;",
          dangerouslyAllowLocalIP: false,
          dangerouslyAllowSVG: false,
          deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
          disableStaticImages: false,
          domains: [],
          formats: ['image/webp'],
          imageSizes: [32, 48, 64, 96, 128, 256, 384],
          loader: 'default',
          loaderFile: '',
          remotePatterns: [],
          localPatterns: [
            {
              pathname:
                '^(?:(?!(?:^|\\/)\\.{1,2}(?:\\/|$))(?:(?:(?!(?:^|\\/)\\.{1,2}(?:\\/|$)).)*?)\\/?)$',
              search: '',
            },
          ],
          maximumRedirects: 3,
          maximumResponseBody: 50000000,
          minimumCacheTTL: 14400,
          path: '/_next/image',
          qualities: [42, 69, 88],
          sizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840, 32, 48, 64, 96, 128, 256, 384],
          unoptimized: false,
          customCacheHandler: false,
        },
      })
    })
  }
})
