// Ported from test/e2e/next-image-new/default/default-static.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { readAttribute, render$ } from '../../element-reads.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely expects a local build failure instead of a successful deployment.
test.describe('Build Error Tests', { skip: forceGate('!deploy') }, () => {
  const isRspack = Boolean(process.env.NEXT_RSPACK)
  const next = createNextApp({
    source: 'test/e2e/next-image-new/default/default-static.test.ts',
    setup: { skipStart: true, disableAutoSkewProtection: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('no-op in dev', () => {})
    return
  }

  test('should throw build error when import statement is used with missing file', async () => {
    await next.patchFile(
      'pages/static-img.js',
      (content) =>
        content!.replace('../public/foo/test-rect.jpg', '../public/foo/test-rect-broken.jpg'),
      async () => {
        const { cliOutput } = await next.call<{ cliOutput: string }>('build')
        expect(cliOutput).toContain(
          "Module not found: Can't resolve '../public/foo/test-rect-broken.jpg"
        )
        expect(cliOutput).toContain('pages/static-img.js')
        if (!isRspack) {
          expect(cliOutput).not.toContain('Import trace for requested module')
        }
      }
    )
  })
})

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely expects a local build failure instead of a successful deployment.
test.describe('Static Image Component Tests', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/default/default-static.test.ts',
    setup: { disableAutoSkewProtection: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let $: Awaited<ReturnType<typeof render$>>

  test.beforeAll(async () => {
    $ = await render$(next, '/static-img')
  })

  test('Should allow an image with a static src to omit height and width', async ({ browser }) => {
    await openPage(browser, next, '/static-img')
    await browser.locator('#basic-static').first().waitFor({ timeout: 5_000 })
    await browser.locator('#blur-png').first().waitFor({ timeout: 5_000 })
    await browser.locator('#blur-webp').first().waitFor({ timeout: 5_000 })
    await browser.locator('#blur-avif').first().waitFor({ timeout: 5_000 })
    await browser.locator('#blur-jpg').first().waitFor({ timeout: 5_000 })
    await browser.locator('#static-svg').first().waitFor({ timeout: 5_000 })
    await browser.locator('#static-gif').first().waitFor({ timeout: 5_000 })
    await browser.locator('#static-bmp').first().waitFor({ timeout: 5_000 })
    await browser.locator('#static-ico').first().waitFor({ timeout: 5_000 })
    await browser.locator('#static-svg-fill').first().waitFor({ timeout: 5_000 })
    await browser.locator('#static-gif-fill').first().waitFor({ timeout: 5_000 })
    await browser.locator('#static-bmp-fill').first().waitFor({ timeout: 5_000 })
    await browser.locator('#static-ico-fill').first().waitFor({ timeout: 5_000 })
    await browser.locator('#static-unoptimized').first().waitFor({ timeout: 5_000 })
  })

  if (!isNextDev) {
    test('Should use immutable cache-control header for static import', async ({ browser }) => {
      await openPage(browser, next, '/static-img')
      await browser.evaluate(`document.getElementById("basic-static").scrollIntoView()`)
      await new Promise((resolve) => setTimeout(resolve, 1000))
      const url = await browser.evaluate<string>(`document.getElementById("basic-static").src`)
      const res = await fetch(url)
      expect(res.headers.get('cache-control')).toBe('public, max-age=315360000, immutable')
    })

    test('Should use immutable cache-control header even when unoptimized', async ({ browser }) => {
      await openPage(browser, next, '/static-img')
      await browser.evaluate(`document.getElementById("static-unoptimized").scrollIntoView()`)
      await new Promise((resolve) => setTimeout(resolve, 1000))
      const url = await browser.evaluate<string>(
        `document.getElementById("static-unoptimized").src`
      )
      const res = await fetch(url)
      expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
    })
  }

  test('should have <head> containing <meta name="viewport"> followed by <link rel="preload"> for priority image', async () => {
    // TODO(as-any): pre-existing cast, not yet reviewed
    // eslint-disable-next-line @next/internal/no-as-any
    let metaViewport = { index: 0, attribs: {} as any }
    // TODO(as-any): pre-existing cast, not yet reviewed
    // eslint-disable-next-line @next/internal/no-as-any
    let linkPreload = { index: 0, attribs: {} as any }
    $('head')
      .children()
      .toArray()
      .forEach((child, index) => {
        const { tagName, attribs } = child
        if (tagName === 'meta' && attribs.name === 'viewport') {
          metaViewport = { index, attribs }
        } else if (tagName === 'link' && attribs.rel === 'preload' && attribs.as === 'image') {
          linkPreload = { index, attribs }
        }
      })
    expect(metaViewport.attribs.content).toContain('width=device-width')
    expect(normalizeURL(linkPreload.attribs.imagesrcset)).toEqual(
      '/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest-rect.HASH.jpg&w=640&q=75 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest-rect.HASH.jpg&w=828&q=75 2x'
    )
    expect(metaViewport.index).toBeLessThan(linkPreload.index)
  })

  test.each([
    ['basic-non-static', '400', '300'],
    ['basic-static', '400', '300'],
    ['blur-png', '400', '400'],
    ['blur-jpg', '400', '400'],
    ['blur-webp', '400', '400'],
    ['blur-avif', '400', '400'],
    ['blur-wide', '1200', '700'],
    ['blur-tall', '160', '394'],
    ['static-svg', '400', '400'],
    ['static-gif', '400', '400'],
    ['static-bmp', '400', '400'],
    ['static-ico', '32', '32'],
  ])(
    'Should automatically provide an image height and width for #%s',
    async (id, width, height) => {
      const img = $(`#${id}`)
      expect(img.attr('width')).toBe(width)
      expect(img.attr('height')).toBe(height)
    }
  )

  test('should use width and height prop to override import', async () => {
    const img = $('#defined-width-and-height')
    expect(img.attr('width')).toBe('150')
    expect(img.attr('height')).toBe('150')
  })

  test('should use height prop to adjust both width and height', async () => {
    const img = $('#defined-height-only')
    expect(img.attr('width')).toBe('600')
    expect(img.attr('height')).toBe('350')
  })

  test('should use width prop to adjust both width and height', async () => {
    const img = $('#defined-width-only')
    expect(img.attr('width')).toBe('400')
    expect(img.attr('height')).toBe('233')
  })

  test('should add a data URL placeholder to an image', async () => {
    const style = $('#data-url-placeholder').attr('style')
    expect(style).toBe(
      `color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml;base64,Cjxzdmcgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIHZlcnNpb249IjEuMSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIiB4bWxuczp4bGluaz0iaHR0cDovL3d3dy53My5vcmcvMTk5OS94bGluayI+CiAgPGRlZnM+CiAgICA8bGluZWFyR3JhZGllbnQgaWQ9ImciPgogICAgICA8c3RvcCBzdG9wLWNvbG9yPSIjMzMzIiBvZmZzZXQ9IjIwJSIgLz4KICAgICAgPHN0b3Agc3RvcC1jb2xvcj0iIzIyMiIgb2Zmc2V0PSI1MCUiIC8+CiAgICAgIDxzdG9wIHN0b3AtY29sb3I9IiMzMzMiIG9mZnNldD0iNzAlIiAvPgogICAgPC9saW5lYXJHcmFkaWVudD4KICA8L2RlZnM+CiAgPHJlY3Qgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIGZpbGw9IiMzMzMiIC8+CiAgPHJlY3QgaWQ9InIiIHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiBmaWxsPSJ1cmwoI2cpIiAvPgogIDxhbmltYXRlIHhsaW5rOmhyZWY9IiNyIiBhdHRyaWJ1dGVOYW1lPSJ4IiBmcm9tPSItMjAwIiB0bz0iMjAwIiBkdXI9IjFzIiByZXBlYXRDb3VudD0iaW5kZWZpbml0ZSIgIC8+Cjwvc3ZnPg==")`
    )
  })

  test('should add a blur placeholder a statically imported jpg', async () => {
    const style = $('#basic-static').attr('style')
    if (isNextDev) {
      if (isTurbopack) {
        expect(style).toContain(
          `color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml`
        )
      } else {
        expect(style).toBe(
          `color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest-rect.f323a148.jpg&w=8&q=70")`
        )
      }
    } else {
      if (isTurbopack) {
        expect(style).toContain(
          `color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml`
        )
      } else {
        expect(style).toBe(
          `color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 240'%3E%3Cfilter id='b' color-interpolation-filters='sRGB'%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3CfeColorMatrix values='1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 100 -1' result='s'/%3E%3CfeFlood x='0' y='0' width='100%25' height='100%25'/%3E%3CfeComposite operator='out' in='s'/%3E%3CfeComposite in2='SourceGraphic'/%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3C/filter%3E%3Cimage width='100%25' height='100%25' x='0' y='0' preserveAspectRatio='none' style='filter: url(%23b);' href='data:image/jpeg;base64,/9j/2wBDAAoKCgoKCgsMDAsPEA4QDxYUExMUFiIYGhgaGCIzICUgICUgMy03LCksNy1RQDg4QFFeT0pPXnFlZXGPiI+7u/v/2wBDAQoKCgoKCgsMDAsPEA4QDxYUExMUFiIYGhgaGCIzICUgICUgMy03LCksNy1RQDg4QFFeT0pPXnFlZXGPiI+7u/v/wgARCAAGAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAACUg//EABwQAAICAgMAAAAAAAAAAAAAABITERQAAwUVIv/aAAgBAQABPwB3H9YmrsuvN5+VxADn/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwB//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwB//9k='/%3E%3C/svg%3E")`
        )
      }
    }
  })

  test('should add a blur placeholder a statically imported png', async () => {
    const style = $('#blur-png').attr('style')
    if (isNextDev) {
      if (isTurbopack) {
        expect(style).toContain(
          `color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml`
        )
      } else {
        expect(style).toBe(
          `color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.3f1a293b.png&w=8&q=70")`
        )
      }
    } else {
      if (isTurbopack) {
        expect(style).toContain(
          `color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml`
        )
      } else {
        expect(style).toBe(
          `color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 320'%3E%3Cfilter id='b' color-interpolation-filters='sRGB'%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3CfeColorMatrix values='1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 100 -1' result='s'/%3E%3CfeFlood x='0' y='0' width='100%25' height='100%25'/%3E%3CfeComposite operator='out' in='s'/%3E%3CfeComposite in2='SourceGraphic'/%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3C/filter%3E%3Cimage width='100%25' height='100%25' x='0' y='0' preserveAspectRatio='none' style='filter: url(%23b);' href='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAMAAADz0U65AAAAElBMVEUAAAA6OjolJSWwsLAfHx/9/f2oxsg2AAAACXBIWXMAAAsSAAALEgHS3X78AAAAH0lEQVQImWNgwAaYmKAMZmYIzcjKyghmsDAysmDTAQAEXAAh8CaqOAAAAABJRU5ErkJggg=='/%3E%3C/svg%3E")`
        )
      }
    }
  })

  test('should add a blur placeholder a statically imported png with fill', async () => {
    const style = $('#blur-png-fill').attr('style')
    if (isNextDev) {
      if (isTurbopack) {
        expect(style).toContain(
          `position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml`
        )
      } else {
        expect(style).toBe(
          `position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.3f1a293b.png&w=8&q=70")`
        )
      }
    } else {
      if (isTurbopack) {
        expect(style).toContain(
          `position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml`
        )
      } else {
        expect(style).toBe(
          `position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 320'%3E%3Cfilter id='b' color-interpolation-filters='sRGB'%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3CfeColorMatrix values='1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 100 -1' result='s'/%3E%3CfeFlood x='0' y='0' width='100%25' height='100%25'/%3E%3CfeComposite operator='out' in='s'/%3E%3CfeComposite in2='SourceGraphic'/%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3C/filter%3E%3Cimage width='100%25' height='100%25' x='0' y='0' preserveAspectRatio='none' style='filter: url(%23b);' href='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAMAAADz0U65AAAAElBMVEUAAAA6OjolJSWwsLAfHx/9/f2oxsg2AAAACXBIWXMAAAsSAAALEgHS3X78AAAAH0lEQVQImWNgwAaYmKAMZmYIzcjKyghmsDAysmDTAQAEXAAh8CaqOAAAAABJRU5ErkJggg=='/%3E%3C/svg%3E")`
        )
      }
    }
  })

  test('should add placeholder with blurDataURL and fill', async () => {
    const style = $('#blurdataurl-fill').attr('style')
    expect(style).toBe(
      `position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' %3E%3Cfilter id='b' color-interpolation-filters='sRGB'%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3CfeColorMatrix values='1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 100 -1' result='s'/%3E%3CfeFlood x='0' y='0' width='100%25' height='100%25'/%3E%3CfeComposite operator='out' in='s'/%3E%3CfeComposite in2='SourceGraphic'/%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3C/filter%3E%3Cimage width='100%25' height='100%25' x='0' y='0' preserveAspectRatio='none' style='filter: url(%23b);' href='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNM/s/wBwAFjwJgf8HDLgAAAABJRU5ErkJggg=='/%3E%3C/svg%3E")`
    )
  })

  test('should add placeholder even when blurDataURL aspect ratio does not match width/height ratio', async () => {
    const style = $('#blurdataurl-ratio').attr('style')
    expect(style).toBe(
      `color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 200'%3E%3Cfilter id='b' color-interpolation-filters='sRGB'%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3CfeColorMatrix values='1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 100 -1' result='s'/%3E%3CfeFlood x='0' y='0' width='100%25' height='100%25'/%3E%3CfeComposite operator='out' in='s'/%3E%3CfeComposite in2='SourceGraphic'/%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3C/filter%3E%3Cimage width='100%25' height='100%25' x='0' y='0' preserveAspectRatio='none' style='filter: url(%23b);' href='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNM/s/wBwAFjwJgf8HDLgAAAABJRU5ErkJggg=='/%3E%3C/svg%3E")`
    )
  })

  test('should load direct imported image', async ({ browser }) => {
    await openPage(browser, next, '/static-img')
    const src = await readAttribute(browser, '#basic-static', 'src')
    expect(normalizeURL(src)).toEqual(
      '/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest-rect.HASH.jpg&w=828&q=75'
    )
    const fullSrc = new URL(src!, next.url)
    const res = await fetch(fullSrc)
    expect(res.status).toBe(200)
  })

  test('should load staticprops imported image', async ({ browser }) => {
    await openPage(browser, next, '/static-img')
    const src = await readAttribute(browser, '#basic-staticprop', 'src')
    expect(normalizeURL(src)).toEqual(
      '/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Fexif-rotation.HASH.jpg&w=256&q=75'
    )
    const fullSrc = new URL(src!, next.url)
    const res = await fetch(fullSrc)
    expect(res.status).toBe(200)
  })
})

function normalizeURL(text: string | null | undefined) {
  return text!
    .replace(/media%2F([\w-]+).[0-9a-z_-]{4,}\.(png|jpe?g)/g, 'media%2F$1.HASH.$2')
    .replace(/_next%2Fstatic%2Fimmutable%2F/g, '_next%2Fstatic%2F')
}
