// Ported from test/e2e/next-image-new/unoptimized/unoptimized.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { readAttribute } from '../../element-reads.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely inspects local build artifacts that deploy tests do not expose.
test.describe('Unoptimized Image Tests', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/unoptimized/unoptimized.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  function runTests(url: string) {
    test(`should not optimize any image (${url})`, async ({ browser }) => {
      await openPage(browser, next, url)
      expect(await readAttribute(browser, '#internal-image', 'src')).toMatch(
        /\/test.png(\?dpl=.*)?/
      )
      expect(await readAttribute(browser, '#static-image', 'src')).toMatch(/test(.*)jpg/)
      expect(await readAttribute(browser, '#external-image', 'src')).toBe(
        'https://image-optimization-test.vercel.app/test.jpg'
      )
      expect(await readAttribute(browser, '#eager-image', 'src')).toMatch(/\/test.webp(\?dpl=.*)?/)

      expect(await readAttribute(browser, '#internal-image', 'srcset')).toBeNull()
      expect(await readAttribute(browser, '#static-image', 'srcset')).toBeNull()
      expect(await readAttribute(browser, '#external-image', 'srcset')).toBeNull()
      expect(await readAttribute(browser, '#eager-image', 'srcset')).toBeNull()

      await browser.evaluate(
        `document.getElementById("internal-image").scrollIntoView({behavior: "smooth"})`
      )
      await browser.evaluate(
        `document.getElementById("static-image").scrollIntoView({behavior: "smooth"})`
      )
      await browser.evaluate(
        `document.getElementById("external-image").scrollIntoView({behavior: "smooth"})`
      )
      await browser.evaluate(
        `document.getElementById("eager-image").scrollIntoView({behavior: "smooth"})`
      )

      await expect
        .poll(() => browser.evaluate(`document.getElementById("external-image").currentSrc`), {
          timeout: 3_000,
        })
        .toBe('https://image-optimization-test.vercel.app/test.jpg')

      expect(await readAttribute(browser, '#internal-image', 'src')).toMatch(
        /\/test.png(\?dpl=.*)?/
      )
      expect(await readAttribute(browser, '#static-image', 'src')).toMatch(/test(.*)jpg/)
      expect(await readAttribute(browser, '#external-image', 'src')).toBe(
        'https://image-optimization-test.vercel.app/test.jpg'
      )
      expect(await readAttribute(browser, '#eager-image', 'src')).toMatch(/\/test.webp(\?dpl=.*)?/)

      expect(await readAttribute(browser, '#internal-image', 'srcset')).toBeNull()
      expect(await readAttribute(browser, '#static-image', 'srcset')).toBeNull()
      expect(await readAttribute(browser, '#external-image', 'srcset')).toBeNull()
      expect(await readAttribute(browser, '#eager-image', 'srcset')).toBeNull()
    })
  }

  test.describe('component', () => {
    runTests('/')
  })

  test.describe('getImageProps', () => {
    runTests('/get-img-props')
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
          qualities: [75],
          sizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840, 32, 48, 64, 96, 128, 256, 384],
          unoptimized: true,
          customCacheHandler: false,
        },
      })
    })
  }
})
