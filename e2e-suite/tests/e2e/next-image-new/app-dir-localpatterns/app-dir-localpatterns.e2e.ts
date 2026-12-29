// Ported from test/e2e/next-image-new/app-dir-localpatterns/app-dir-localpatterns.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import { getSrc } from '../image.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely inspects local build artifacts that deploy tests do not expose.
test.describe('Image localPatterns config', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/app-dir-localpatterns/app-dir-localpatterns.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should load matching images', async ({ browser }) => {
    await openPage(browser, next, '/')
    if (isNextDev) {
      await overlay(browser).waitForNoRedbox()
    }
    const ids = ['nested-assets', 'static-img']
    const urls = await Promise.all(ids.map((id) => getSrc(browser, next, id)))
    const responses = await Promise.all(urls.map((url) => fetch(next.url + url)))
    const statuses = responses.map((res) => res.status)
    expect(statuses).toEqual([200, 200])
  })

  test.each(['does-not-exist', 'nested-assets-query', 'nested-blocked', 'top-level'])(
    'should block unmatched image %s',
    async (id: string, { browser }) => {
      const page = '/' + id
      await openPage(browser, next, page)
      if (isNextDev) {
        await overlay(browser).waitForRedbox()
        expect(await overlay(browser).getRedboxHeader()).toMatch(
          /Invalid src prop (.+) on `next\/image` does not match `images.localPatterns` configured/g
        )
      } else {
        const url = await getSrc(browser, next, id)
        const res = await fetch(next.url + url)
        expect(res.status).toBe(400)
      }
    }
  )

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
                '^(?:\\/assets(?:\\/(?!\\.{1,2}(?:\\/|$))(?:(?:(?!(?:^|\\/)\\.{1,2}(?:\\/|$)).)*?)|$))$',
              search: '',
            },
            {
              pathname:
                '^(?:\\/_next\\/static\\/media(?:\\/(?!\\.{1,2}(?:\\/|$))(?:(?:(?!(?:^|\\/)\\.{1,2}(?:\\/|$)).)*?)|$))$',
              search: '',
            },
            {
              pathname:
                '^(?:\\/_next\\/static\\/immutable\\/media(?:\\/(?!\\.{1,2}(?:\\/|$))(?:(?:(?!(?:^|\\/)\\.{1,2}(?:\\/|$)).)*?)|$))$',
              search: '',
            },
          ],
          maximumRedirects: 3,
          maximumResponseBody: 50000000,
          minimumCacheTTL: 14400,
          path: '/_next/image',
          qualities: [75],
          sizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840, 32, 48, 64, 96, 128, 256, 384],
          unoptimized: false,
          customCacheHandler: false,
        },
      })
    })
  }
})
