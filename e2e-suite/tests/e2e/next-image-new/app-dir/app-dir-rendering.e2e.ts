// Ported from test/e2e/next-image-new/app-dir/app-dir-rendering.test.ts
import { setTimeout as wait } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import validateHTML from 'html-validator'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import { attribute, deploymentQueries, element, getSrc, logMessages } from '../image.util.ts'
import { registerImageStyleTests } from '../image-style-tests.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely inspects local build artifacts that deploy tests do not expose.
test.describe('Image Component App Dir Tests', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/app-dir/app-dir-rendering.test.ts',
    setup: { disableAutoSkewProtection: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let dpl: string
  let assetDpl: string
  test.beforeAll(() => {
    ;({ dpl, assetDpl } = deploymentQueries(next))
  })

  test('should work when using flexbox', async ({ browser }) => {
    await openPage(browser, next, '/flex')
    await expect
      .poll(() => browser.evaluate(`document.getElementById('basic-image').width`), {
        timeout: 3_000,
      })
      .not.toBe(0)
  })

  test('should work when using overrideSrc prop', async ({ browser }) => {
    await openPage(browser, next, '/override-src')
    await expect
      .poll(() => browser.evaluate(`document.getElementById('override-src').width`), {
        timeout: 3_000,
      })
      .not.toBe(0)

    await expect
      .poll(() => browser.evaluate(`document.getElementById('override-src').currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test(.*)jpg/)
    await expect
      .poll(() => browser.evaluate(`document.getElementById('override-src').src`), {
        timeout: 3_000,
      })
      .toMatch(/myoverride/)
  })

  test('should work with sizes and automatically use responsive srcset', async ({ browser }) => {
    await openPage(browser, next, '/sizes')
    const id = 'sizes1'
    expect(await getSrc(browser, next, id)).toBe(`/_next/image?url=%2Fwide.png&w=3840&q=75${dpl}`)
    expect(await attribute(browser, `#${id}`, 'srcset')).toBe(
      `/_next/image?url=%2Fwide.png&w=32&q=75${dpl} 32w, /_next/image?url=%2Fwide.png&w=48&q=75${dpl} 48w, /_next/image?url=%2Fwide.png&w=64&q=75${dpl} 64w, /_next/image?url=%2Fwide.png&w=96&q=75${dpl} 96w, /_next/image?url=%2Fwide.png&w=128&q=75${dpl} 128w, /_next/image?url=%2Fwide.png&w=256&q=75${dpl} 256w, /_next/image?url=%2Fwide.png&w=384&q=75${dpl} 384w, /_next/image?url=%2Fwide.png&w=640&q=75${dpl} 640w, /_next/image?url=%2Fwide.png&w=750&q=75${dpl} 750w, /_next/image?url=%2Fwide.png&w=828&q=75${dpl} 828w, /_next/image?url=%2Fwide.png&w=1080&q=75${dpl} 1080w, /_next/image?url=%2Fwide.png&w=1200&q=75${dpl} 1200w, /_next/image?url=%2Fwide.png&w=1920&q=75${dpl} 1920w, /_next/image?url=%2Fwide.png&w=2048&q=75${dpl} 2048w, /_next/image?url=%2Fwide.png&w=3840&q=75${dpl} 3840w`
    )
    expect(await attribute(browser, `#${id}`, 'sizes')).toBe('(max-width: 2048px) 1200px, 3840px')
  })

  test('should render no wrappers or sizers', async ({ browser }) => {
    await openPage(browser, next, '/wrapper-div', { recordLogs: true })

    const numberOfChildren = await browser.evaluate(
      `document.getElementById('image-container1').children.length`
    )
    expect(numberOfChildren).toBe(1)
    const childElementType = await browser.evaluate(
      `document.getElementById('image-container1').children[0].nodeName`
    )
    expect(childElementType).toBe('IMG')

    expect(await attribute(browser, '#img1', 'style')).toBe('color:transparent')
    expect(await attribute(browser, '#img1', 'height')).toBe('700')
    expect(await attribute(browser, '#img1', 'width')).toBe('1200')
    expect(await attribute(browser, '#img1', 'srcset')).toBe(
      `/_next/image?url=%2Fwide.png&w=1200&q=75${dpl} 1x, /_next/image?url=%2Fwide.png&w=3840&q=75${dpl} 2x`
    )
    expect(await attribute(browser, '#img1', 'loading')).toBe('eager')

    expect(await attribute(browser, '#img2', 'style')).toBe(
      'color:transparent;padding-left:4rem;width:100%;object-position:30% 30%'
    )
    expect(await attribute(browser, '#img2', 'height')).toBe('700')
    expect(await attribute(browser, '#img2', 'width')).toBe('1200')
    expect(await attribute(browser, '#img2', 'srcset')).toBe(
      `/_next/image?url=%2Fwide.png&w=32&q=75${dpl} 32w, /_next/image?url=%2Fwide.png&w=48&q=75${dpl} 48w, /_next/image?url=%2Fwide.png&w=64&q=75${dpl} 64w, /_next/image?url=%2Fwide.png&w=96&q=75${dpl} 96w, /_next/image?url=%2Fwide.png&w=128&q=75${dpl} 128w, /_next/image?url=%2Fwide.png&w=256&q=75${dpl} 256w, /_next/image?url=%2Fwide.png&w=384&q=75${dpl} 384w, /_next/image?url=%2Fwide.png&w=640&q=75${dpl} 640w, /_next/image?url=%2Fwide.png&w=750&q=75${dpl} 750w, /_next/image?url=%2Fwide.png&w=828&q=75${dpl} 828w, /_next/image?url=%2Fwide.png&w=1080&q=75${dpl} 1080w, /_next/image?url=%2Fwide.png&w=1200&q=75${dpl} 1200w, /_next/image?url=%2Fwide.png&w=1920&q=75${dpl} 1920w, /_next/image?url=%2Fwide.png&w=2048&q=75${dpl} 2048w, /_next/image?url=%2Fwide.png&w=3840&q=75${dpl} 3840w`
    )
    expect(await attribute(browser, '#img2', 'loading')).toBe('lazy')

    expect(await attribute(browser, '#img3', 'style')).toBe('color:transparent')
    expect(await attribute(browser, '#img3', 'srcset')).toBe(
      `/_next/image?url=%2Ftest.png&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.png&w=828&q=75${dpl} 2x`
    )
    if (isNextDev) {
      await wait(1000)
      const warnings = (await logMessages(browser)).join('\n')
      expect(warnings).toMatch(
        /Image with src "\/wide.png" is rendered with a different aspect ratio than its intrinsic dimensions./gm
      )
      expect(warnings).not.toMatch(
        /Image with src "\/test.png" is rendered with a different aspect ratio than its intrinsic dimensions./gm
      )
    }
  })

  test('should lazy load with placeholder=blur', async ({ browser }) => {
    await openPage(browser, next, '/placeholder-blur')

    // blur1
    expect(normalizeURL((await attribute(browser, '#blur1', 'src'))!)).toBe(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=75${assetDpl}`
    )
    expect(normalizeURL((await attribute(browser, '#blur1', 'srcset'))!)).toBe(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=640&q=75${assetDpl} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=75${assetDpl} 2x`
    )
    expect(await attribute(browser, '#blur1', 'loading')).toBe('lazy')
    expect(await attribute(browser, '#blur1', 'sizes')).toBeNull()
    expect(await attribute(browser, '#blur1', 'style')).toContain(
      'color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;'
    )
    expect(await attribute(browser, '#blur1', 'height')).toBe('400')
    expect(await attribute(browser, '#blur1', 'width')).toBe('400')
    await browser.evaluate(`document.getElementById("blur1").scrollIntoView({behavior: "smooth"})`)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("blur1").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test(.*)jpg/)
    expect(normalizeURL((await attribute(browser, '#blur1', 'src'))!)).toBe(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=75${assetDpl}`
    )
    expect(normalizeURL((await attribute(browser, '#blur1', 'srcset'))!)).toBe(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=640&q=75${assetDpl} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=75${assetDpl} 2x`
    )
    expect(await attribute(browser, '#blur1', 'loading')).toBe('lazy')
    expect(await attribute(browser, '#blur1', 'sizes')).toBeNull()
    expect(await attribute(browser, '#blur1', 'style')).toBe('color: transparent;')
    expect(await attribute(browser, '#blur1', 'height')).toBe('400')
    expect(await attribute(browser, '#blur1', 'width')).toBe('400')

    // blur2
    expect(normalizeURL((await attribute(browser, '#blur2', 'src'))!)).toBe(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=3840&q=75${assetDpl}`
    )
    expect(normalizeURL((await attribute(browser, '#blur2', 'srcset'))!)).toBe(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=384&q=75${assetDpl} 384w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=640&q=75${assetDpl} 640w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=750&q=75${assetDpl} 750w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=75${assetDpl} 828w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=1080&q=75${assetDpl} 1080w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=1200&q=75${assetDpl} 1200w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=1920&q=75${assetDpl} 1920w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=2048&q=75${assetDpl} 2048w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=3840&q=75${assetDpl} 3840w`
    )
    expect(await attribute(browser, '#blur2', 'sizes')).toBe('50vw')
    expect(await attribute(browser, '#blur2', 'loading')).toBe('lazy')
    expect(await attribute(browser, '#blur2', 'style')).toContain(
      'color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat'
    )
    expect(await attribute(browser, '#blur2', 'height')).toBe('400')
    expect(await attribute(browser, '#blur2', 'width')).toBe('400')
    await browser.evaluate(`document.getElementById("blur2").scrollIntoView({behavior: "smooth"})`)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("blur2").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test(.*)png/)
    expect(normalizeURL((await attribute(browser, '#blur2', 'src'))!)).toBe(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=3840&q=75${assetDpl}`
    )
    expect(normalizeURL((await attribute(browser, '#blur2', 'srcset'))!)).toBe(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=384&q=75${assetDpl} 384w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=640&q=75${assetDpl} 640w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=750&q=75${assetDpl} 750w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=75${assetDpl} 828w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=1080&q=75${assetDpl} 1080w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=1200&q=75${assetDpl} 1200w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=1920&q=75${assetDpl} 1920w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=2048&q=75${assetDpl} 2048w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=3840&q=75${assetDpl} 3840w`
    )
    expect(await attribute(browser, '#blur2', 'sizes')).toBe('50vw')
    expect(await attribute(browser, '#blur2', 'loading')).toBe('lazy')
    expect(await attribute(browser, '#blur2', 'style')).toBe('color: transparent;')
    expect(await attribute(browser, '#blur2', 'height')).toBe('400')
    expect(await attribute(browser, '#blur2', 'width')).toBe('400')
  })

  test('should handle the styles prop appropriately', async ({ browser }) => {
    await openPage(browser, next, '/style-prop')

    expect(await attribute(browser, '#with-styles', 'style')).toBe(
      'color:transparent;border-radius:10px;padding:10px'
    )
    expect(await attribute(browser, '#with-overlapping-styles', 'style')).toBe(
      'color:transparent;width:10px;border-radius:10px;margin:15px'
    )
    expect(await attribute(browser, '#without-styles', 'style')).toBe('color:transparent')
  })

  test('should warn when legacy prop layout=fill', async ({ browser }) => {
    await openPage(browser, next, '/legacy-layout-fill', { recordLogs: true })
    const img = await element(browser, '#img')
    expect(await img.getAttribute('data-nimg')).toBe('fill')
    expect(await img.getAttribute('sizes')).toBe('200px')
    expect(await img.getAttribute('src')).toBe(`/_next/image?url=%2Ftest.jpg&w=3840&q=75${dpl}`)
    expect(await img.getAttribute('srcset')).toContain(
      `/_next/image?url=%2Ftest.jpg&w=640&q=75${dpl} 640w,`
    )
    expect(await img.getAttribute('style')).toBe(
      'position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;object-fit:cover;object-position:10% 10%;color:transparent'
    )
    if (isNextDev) {
      await overlay(browser).waitForNoRedbox()
      const warnings = (await logMessages(browser)).join('\n')
      expect(warnings).toContain(
        'Image with src "/test.jpg" has legacy prop "layout". Did you forget to run the codemod?'
      )
      expect(warnings).toContain(
        'Image with src "/test.jpg" has legacy prop "objectFit". Did you forget to run the codemod?'
      )
      expect(warnings).toContain(
        'Image with src "/test.jpg" has legacy prop "objectPosition". Did you forget to run the codemod?'
      )
    }
  })

  test('should warn when legacy prop layout=responsive', async ({ browser }) => {
    await openPage(browser, next, '/legacy-layout-responsive', { recordLogs: true })
    const img = await element(browser, '#img')
    expect(await img.getAttribute('sizes')).toBe('100vw')
    expect(await img.getAttribute('data-nimg')).toBe('1')
    expect(await img.getAttribute('src')).toBe(`/_next/image?url=%2Ftest.png&w=3840&q=75${dpl}`)
    expect(await img.getAttribute('srcset')).toContain(
      `/_next/image?url=%2Ftest.png&w=640&q=75${dpl} 640w,`
    )
    expect(await img.getAttribute('style')).toBe('color:transparent;width:100%;height:auto')
    if (isNextDev) {
      await overlay(browser).waitForNoRedbox()
      const warnings = (await logMessages(browser)).join('\n')
      expect(warnings).toContain(
        'Image with src "/test.png" has legacy prop "layout". Did you forget to run the codemod?'
      )
    }
  })

  test('should render picture via getImageProps', async ({ browser }) => {
    await openPage(browser, next, '/picture')
    // Wait for image to load:
    await expect
      .poll(() => browser.evaluate(`document.querySelector('img').naturalWidth`), {
        timeout: 3_000,
      })
      .not.toBe(0)
    const img = await element(browser, 'img')
    expect(await img.getAttribute('alt')).toBe('Hero')
    expect(await img.getAttribute('width')).toBe('400')
    expect(await img.getAttribute('height')).toBe('400')
    expect(await img.getAttribute('fetchPriority')).toBeNull()
    expect(await img.getAttribute('sizes')).toBeNull()
    expect(await img.getAttribute('src')).toBe(
      `/_next/image?url=%2Ftest_light.png&w=828&q=75${dpl}`
    )
    expect(await img.getAttribute('srcset')).toBe(null)
    expect(await img.getAttribute('style')).toBe('color:transparent')
    const source1 = await element(browser, 'source:first-of-type', 'attached')
    expect(await source1.getAttribute('srcset')).toBe(
      `/_next/image?url=%2Ftest.png&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.png&w=828&q=75${dpl} 2x`
    )
    const source2 = await element(browser, 'source:last-of-type', 'attached')
    expect(await source2.getAttribute('srcset')).toBe(
      `/_next/image?url=%2Ftest_light.png&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest_light.png&w=828&q=75${dpl} 2x`
    )
  })

  if (!isNextDev || isTurbopack) {
    registerImageStyleTests(next)
  }

  test('should be valid HTML', async () => {
    const res = await fetch(next.url + '/valid-html-w3c', {
      headers: {
        'User-Agent': 'Discordbot',
      },
    })
    const html = await res.text()

    const result = (await validateHTML({
      data: html,
      format: 'json',
      isLocal: true,
      validator: 'whatwg',
    })) as any
    expect(result.isValid).toBe(true)
    expect(result.errors).toEqual([])

    const $ = cheerio.load(html)
    expect($('img').length).toBeGreaterThan(0)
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
          unoptimized: false,
          customCacheHandler: false,
        },
      })
    })
  }
})

function normalizeURL(text: string) {
  return text
    .replace(/test\.[0-9a-z_-]{4,}\.(png|jpe?g)/g, 'test.HASH.$1')
    .replace(/_next%2Fstatic%2Fimmutable%2F/g, '_next%2Fstatic%2F')
}
