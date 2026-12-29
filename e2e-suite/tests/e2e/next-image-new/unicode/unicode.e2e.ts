// Ported from test/e2e/next-image-new/unicode/unicode.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { readAttribute } from '../../element-reads.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely inspects local build artifacts that deploy tests do not expose.
test.describe('Image Component Unicode Image URL', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/unicode/unicode.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should load static unicode image', async ({ browser }) => {
    await openPage(browser, next, '/')
    const src = await readAttribute(browser, '#static', 'src')
    expect(src).toMatch(
      /_next%2Fstatic%2F(immutable%2F)?media%2F%C3%A4%C3%B6%C3%BC%C5%A1%C4%8D%C5%99%C3%AD(.+)png/
    )
    const fullSrc = new URL(src!, next.url)
    const res = await fetch(next.url + fullSrc.pathname + fullSrc.search)
    expect(res.status).toBe(200)
  })

  test('should load internal unicode image', async ({ browser }) => {
    await openPage(browser, next, '/')
    const src = await readAttribute(browser, '#internal', 'src')
    expect(src).toMatch('/_next/image?url=%2F%C3%A4%C3%B6%C3%BC%C5%A1%C4%8D%C5%99%C3%AD.png')
    const fullSrc = new URL(src!, next.url)
    const res = await fetch(next.url + fullSrc.pathname + fullSrc.search)
    expect(res.status).toBe(200)
  })

  test('should load external unicode image', async ({ browser }) => {
    await openPage(browser, next, '/')
    const src = await readAttribute(browser, '#external', 'src')
    expect(src).toMatch(
      '/_next/image?url=https%3A%2F%2Fimage-optimization-test.vercel.app%2F%C3%A4%C3%B6%C3%BC%C5%A1%C4%8D%C5%99%C3%AD.png'
    )
    const fullSrc = new URL(src!, next.url)
    const res = await fetch(next.url + fullSrc.pathname + fullSrc.search)
    expect(res.status).toBe(200)
  })

  test('should load internal image with space', async ({ browser }) => {
    await openPage(browser, next, '/')
    const src = await readAttribute(browser, '#internal-space', 'src')
    expect(src).toMatch('/_next/image?url=%2Fhello%2520world.jpg')
    const fullSrc = new URL(src!, next.url)
    const res = await fetch(next.url + fullSrc.pathname + fullSrc.search)
    expect(res.status).toBe(200)
  })

  test('should load external image with space', async ({ browser }) => {
    await openPage(browser, next, '/')
    const src = await readAttribute(browser, '#external-space', 'src')
    expect(src).toMatch(
      '/_next/image?url=https%3A%2F%2Fimage-optimization-test.vercel.app%2Fhello%2520world.jpg'
    )
    const fullSrc = new URL(src!, next.url)
    const res = await fetch(next.url + fullSrc.pathname + fullSrc.search)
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
          remotePatterns: [
            {
              protocol: 'https',
              hostname: '^(?:^(?:image\\-optimization\\-test\\.vercel\\.app)$)$',
              port: '',
              pathname: '^(?:\\/(?!\\.{1,2}(?:\\/|$))(?:(?:(?!(?:^|\\/)\\.{1,2}(?:\\/|$)).)*?))$',
              search: '',
            },
          ],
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
          unoptimized: false,
          customCacheHandler: false,
        },
      })
    })
  }
})
