// Ported from test/e2e/next-image-legacy/default/default-static.test.ts
import { setTimeout as wait } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot } from '../../../../support/overlay.ts'
import { attribute, element, renderHTML } from '../../next-image-new/image.util.ts'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'
const isRspack = Boolean(process.env.NEXT_RSPACK)

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely expects a local build failure instead of a successful deployment.
test.describe('Build Error Tests', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-legacy/default/default-static.test.ts',
    setup: { skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test(
    'should throw build error when import statement is used with missing file',
    { skip: isNextStart ? false : 'the source runs it only under next start' },
    async () => {
      await next.patchFile(
        'pages/static-img.js',
        (content) =>
          content!.replace('../public/foo/test-rect.jpg', '../public/foo/test-rect-broken.jpg'),
        async () => {
          const { cliOutput } = await next.call<{ cliOutput: string }>('build')
          expect(cliOutput).toContain(
            "Module not found: Can't resolve '../public/foo/test-rect-broken.jpg"
          )
          if (isTurbopack) {
            expect(cliOutput).toContain('pages/static-img.js')
          } else {
            expect(cliOutput).toContain('./pages/static-img.js')
          }
          if (!isRspack) {
            expect(cliOutput).not.toContain('Import trace for requested module')
          }
        }
      )
    }
  )
})

test.describe('Static Image Component Tests', () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-legacy/default/default-static.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let html: string

  test.beforeAll(async () => {
    html = await renderHTML(next, '/static-img')
  })

  test('Should allow an image with a static src to omit height and width', async ({ browser }) => {
    await openPage(browser, next, '/static-img')
    await element(browser, '#basic-static')
    await element(browser, '#blur-png')
    await element(browser, '#blur-webp')
    await element(browser, '#blur-avif')
    await element(browser, '#blur-jpg')
    await element(browser, '#static-svg')
    await element(browser, '#static-gif')
    await element(browser, '#static-bmp')
    await element(browser, '#static-ico')
    await element(browser, '#static-unoptimized')
  })

  test(
    'Should use immutable cache-control header for static import',
    { skip: isNextStart ? false : 'the source runs it only under next start' },
    async ({ browser }) => {
      await openPage(browser, next, '/static-img')
      await browser.evaluate(`document.getElementById("basic-static").scrollIntoView()`)
      await wait(1000)
      const url = await browser.evaluate<string>(`document.getElementById("basic-static").src`)
      const res = await fetch(url)
      expect(res.headers.get('cache-control')).toBe('public, max-age=315360000, immutable')
    }
  )

  test(
    'Should use immutable cache-control header even when unoptimized',
    { skip: isNextStart ? false : 'the source runs it only under next start' },
    async ({ browser }) => {
      await openPage(browser, next, '/static-img')
      await browser.evaluate(`document.getElementById("static-unoptimized").scrollIntoView()`)
      await wait(1000)
      const url = await browser.evaluate<string>(
        `document.getElementById("static-unoptimized").src`
      )
      const res = await fetch(url)
      expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
    }
  )

  test('Should automatically provide an image height and width', async () => {
    expect(html).toContain('width:400px;height:300px')
  })

  test('Should allow provided width and height to override intrinsic', async () => {
    expect(html).toContain('width:200px;height:200px')
    expect(html).not.toContain('width:400px;height:400px')
  })

  test('Should add a blur placeholder to statically imported jpg', async () => {
    const $ = cheerio.load(html)
    const style = $('#basic-static').attr('style')
    if (isNextDev && !isTurbopack) {
      // In webpack dev, `next/legacy/image` emits a dynamic blur URL via the
      // image optimizer route instead of an inlined base64 data URL, to avoid
      // slowing down the dev server (see
      // `packages/next/src/build/webpack/loaders/next-image-loader/blur.ts`).
      await expectInlineSnapshot(
        replaceBlurUrl(style!),
        `"position:absolute;top:0;left:0;bottom:0;right:0;box-sizing:border-box;padding:0;border:none;margin:auto;display:block;width:0;height:0;min-width:100%;max-width:100%;min-height:100%;max-height:100%;background-size:cover;background-position:0% 0%;filter:blur(20px);background-image:url("<REPLACED_BLUR_URL>")"`
      )
    } else {
      await expectInlineSnapshot(
        replaceDataUrl(style!),
        `"position:absolute;top:0;left:0;bottom:0;right:0;box-sizing:border-box;padding:0;border:none;margin:auto;display:block;width:0;height:0;min-width:100%;max-width:100%;min-height:100%;max-height:100%;background-size:cover;background-position:0% 0%;filter:blur(20px);background-image:url("data:<REPLACED>")"`
      )
    }
  })

  test('Should add a blur placeholder to statically imported png', async () => {
    const $ = cheerio.load(html)
    const style = $('#basic-static')[2].attribs.style
    if (isTurbopack) {
      await expectInlineSnapshot(
        style,
        `"position:absolute;top:0;left:0;bottom:0;right:0;box-sizing:border-box;padding:0;border:none;margin:auto;display:block;width:0;height:0;min-width:100%;max-width:100%;min-height:100%;max-height:100%;background-size:cover;background-position:0% 0%;filter:blur(20px);background-image:url("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAMAAAAICAYAAAA870V8AAAARUlEQVR42l3MoQ0AQQhE0XG7xWwIJSBIKBRJOZRBEXOWnPjimQ8AXC3ce+nuPOcQEcHuppkRVcWZYWYSIkJV5XvvN9j4AFZHJTnjDHb/AAAAAElFTkSuQmCC")"`
      )
    } else if (isNextDev) {
      // In webpack dev, `next/legacy/image` emits a dynamic blur URL via the
      // image optimizer route instead of an inlined base64 data URL, to avoid
      // slowing down the dev server (see
      // `packages/next/src/build/webpack/loaders/next-image-loader/blur.ts`).
      await expectInlineSnapshot(
        replaceBlurUrl(style!),
        `"position:absolute;top:0;left:0;bottom:0;right:0;box-sizing:border-box;padding:0;border:none;margin:auto;display:block;width:0;height:0;min-width:100%;max-width:100%;min-height:100%;max-height:100%;background-size:cover;background-position:0% 0%;filter:blur(20px);background-image:url("<REPLACED_BLUR_URL>")"`
      )
    } else {
      // In webpack start, the exact base64 output of the blur placeholder
      // depends on the environment's sharp/libvips version, so normalize the
      // data URL contents to only assert the data URL prefix.
      await expectInlineSnapshot(
        replaceDataUrl(style!),
        `"position:absolute;top:0;left:0;bottom:0;right:0;box-sizing:border-box;padding:0;border:none;margin:auto;display:block;width:0;height:0;min-width:100%;max-width:100%;min-height:100%;max-height:100%;background-size:cover;background-position:0% 0%;filter:blur(20px);background-image:url("data:<REPLACED>")"`
      )
    }
  })

  test('should load direct imported image', async ({ browser }) => {
    await openPage(browser, next, '/static-img')
    const src = await attribute(browser, '#basic-static', 'src')
    expect(src).toMatch(
      /_next\/image\?url=%2F_next%2Fstatic%2F(immutable%2F)?media%2Ftest-rect(.+)\.jpg&w=828&q=75/
    )
    const fullSrc = new URL(src!, next.url)
    const res = await fetch(fullSrc)
    expect(res.status).toBe(200)
  })

  test('should load staticprops imported image', async ({ browser }) => {
    await openPage(browser, next, '/static-img')
    const src = await attribute(browser, '#basic-staticprop', 'src')
    expect(src).toMatch(
      /_next\/image\?url=%2F_next%2Fstatic%2F(immutable%2F)?media%2Fexif-rotation(.+)\.jpg&w=256&q=75/
    )
    const fullSrc = new URL(src!, next.url)
    const res = await fetch(fullSrc)
    expect(res.status).toBe(200)
  })
})

function replaceDataUrl(styles: string) {
  return styles.replace(/url\("data:[^"]+"\)/g, 'url("data:<REPLACED>")')
}

// Webpack dev emits a dynamic blur URL that points at the image optimizer
// route, e.g. `/_next/image?url=...&w=8&q=70`. Normalize it so the snapshot
// only asserts the style shape, not the encoded src.
function replaceBlurUrl(styles: string) {
  return styles.replace(/url\("\/_next\/image\?[^"]+"\)/g, 'url("<REPLACED_BLUR_URL>")')
}
