// Ported from test/e2e/next-image-new/default/default-rendering.test.ts
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import validateHTML from 'html-validator'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import {
  attribute,
  deploymentQueries,
  element,
  getComputed,
  getComputedStyle,
  getRatio,
  getSrc,
  listClientChunks,
  logMessages,
  renderHTML,
} from '../image.util.ts'

// Deploy mode exclusion: This suite reads local build artifacts that deployments do not expose.
// Image URL assertions assume local-relative `/_next/image?url=...`
// paths and access to `.next/static` on disk; deploy mode rewrites URLs
// through the Vercel hostname and has no on-disk `.next/`.
test.describe('Image Component Default Tests', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/default/default-rendering.test.ts',
    setup: { disableAutoSkewProtection: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let dpl: string
  test.beforeAll(() => {
    ;({ dpl } = deploymentQueries(next))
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

  test('should correctly ignore prose styles', async ({ browser }) => {
    await openPage(browser, next, '/prose')

    const id = 'prose-image'

    // Wait for image to load:
    await expect
      .poll(() => browser.evaluate(`document.getElementById(${JSON.stringify(id)}).naturalWidth`), {
        timeout: 3_000,
      })
      .toBeGreaterThan(0)

    await wait(1000)

    const computedWidth = await getComputed(browser, id, 'width')
    const computedHeight = await getComputed(browser, id, 'height')
    expect(getRatio(computedWidth, computedHeight)).toBeCloseTo(1, 1)
  })

  test('should apply style inheritance for img elements but not wrapper elements', async ({
    browser,
  }) => {
    await openPage(browser, next, '/style-inheritance')

    // The old `browser.eval` ignored errors, and this needs it: in dev the
    // fixture throws (`width` with `fill`), so the page has no footer.
    await browser.evaluate(`document.querySelector("footer")?.scrollIntoView({behavior: "smooth"})`)

    const imagesWithIds = await browser.evaluate(`
      function foo() {
        const imgs = document.querySelectorAll("img[id]");
        for (let img of imgs) {
          const br = window.getComputedStyle(img).getPropertyValue("border-radius");
          if (!br) return 'no-border-radius';
          if (br !== '139px') return br;
        }
        return true;
      }()
    `)
    expect(imagesWithIds).toBe(true)

    const allSpans = await browser.evaluate(`
      function foo() {
        const spans = document.querySelectorAll("span");
        for (let span of spans) {
          const m = window.getComputedStyle(span).getPropertyValue("margin");
          if (m && m !== '0px') return m;
        }
        return false;
      }()
    `)
    expect(allSpans).toBe(false)
  })

  test('should apply filter style after image loads', async ({ browser }) => {
    await openPage(browser, next, '/style-filter')
    await element(browser, '#img-plain')
    await expect
      .poll(() => getSrc(browser, next, 'img-plain'), { timeout: 3_000 })
      .toMatch(/^\/_next\/image/)
    await element(browser, '#img-blur')
    await expect
      .poll(() => getSrc(browser, next, 'img-blur'), { timeout: 3_000 })
      .toMatch(/^\/_next\/image/)
    await wait(1000)

    expect(await getComputedStyle(browser, 'img-plain', 'filter')).toBe('opacity(0.5)')
    // The source expects '30%', as Chromium 149 writes it. e2e's Chromium 159 adds the `auto`.
    expect(await getComputedStyle(browser, 'img-plain', 'background-size')).toBe('30% auto')
    expect(await getComputedStyle(browser, 'img-plain', 'background-image')).toMatch('iVBORw0KGgo=')
    expect(await getComputedStyle(browser, 'img-plain', 'background-position')).toBe('1px 2px')

    expect(await getComputedStyle(browser, 'img-blur', 'filter')).toBe('opacity(0.5)')
    expect(await getComputedStyle(browser, 'img-blur', 'background-size')).toBe('30% auto')
    expect(await getComputedStyle(browser, 'img-blur', 'background-image')).toMatch('iVBORw0KGgo=')
    expect(await getComputedStyle(browser, 'img-blur', 'background-position')).toBe('1px 2px')
  })

  test('should emit image for next/dynamic with non ssr case', async ({ browser }) => {
    await openPage(browser, next, '/dynamic-static-img')
    const img = await element(browser, '#dynamic-loaded-static-jpg')
    const src = await img.getAttribute('src')
    const res = await fetch(next.url + src)
    expect(res.status).toBe(200)
  })

  test.describe('Fill-mode tests', () => {
    test('should include a data-attribute on fill images', async ({ browser }) => {
      await openPage(browser, next, '/fill')
      expect(await attribute(browser, '#fill-image-1', 'data-nimg')).toBe('fill')
    })
    test('should add position:absolute to fill images', async ({ browser }) => {
      await openPage(browser, next, '/fill')
      expect(await getComputedStyle(browser, 'fill-image-1', 'position')).toBe('absolute')
    })
    test('should add 100% width and height to fill images', async ({ browser }) => {
      await openPage(browser, next, '/fill')
      expect(await browser.evaluate(`document.getElementById("fill-image-1").style.height`)).toBe(
        '100%'
      )
      expect(await browser.evaluate(`document.getElementById("fill-image-1").style.width`)).toBe(
        '100%'
      )
    })
    test('should add position styles to fill images', async ({ browser }) => {
      await openPage(browser, next, '/fill')
      expect(
        await browser.evaluate(`document.getElementById("fill-image-1").getAttribute('style')`)
      ).toBe(
        'position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent'
      )
    })
    if (isNextDev) {
      test('should not log incorrect warnings', async ({ browser }) => {
        await openPage(browser, next, '/fill', { recordLogs: true })
        await wait(1000)
        const warnings = (await logMessages(browser)).join('\n')
        expect(warnings).not.toMatch(/Image with src (.*) has "fill"/gm)
        expect(warnings).not.toMatch(
          /Image with src (.*) is smaller than 40x40. Consider removing(.*)/gm
        )
      })
      test('should log warnings when using fill mode incorrectly', async ({ browser }) => {
        await openPage(browser, next, '/fill-warnings', { recordLogs: true })
        await wait(1000)
        const warnings = (await logMessages(browser)).join('\n')
        expect(warnings).toContain(
          'Image with src "/wide.png" has "fill" and parent element with invalid "position". Provided "static" should be one of absolute,fixed,relative.'
        )
        expect(warnings).toContain(
          'Image with src "/wide.png" has "fill" and a height value of 0. This is likely because the parent element of the image has not been styled to have a set height.'
        )
        expect(warnings).toContain(
          'Image with src "/wide.png" has "fill" but is missing "sizes" prop. Please add it to improve page performance. Read more:'
        )
        expect(warnings).toContain(
          'Image with src "/test.png" has "fill" prop and "sizes" prop of "100vw", but image is not rendered at full viewport width. Please adjust "sizes" to improve page performance. Read more:'
        )
      })
      test('should not log warnings when image unmounts', async ({ browser }) => {
        await openPage(browser, next, '/should-not-warn-unmount', { recordLogs: true })
        await wait(1000)
        const warnings = (await logMessages(browser)).join('\n')
        expect(warnings).not.toContain('Image with src "/test.jpg" has "fill" and parent element')
      })
    }
  })
  // Tests that use the `unsized` attribute:
  if (!isNextDev) {
    test('should correctly rotate image', async ({ browser }) => {
      await openPage(browser, next, '/rotated')

      const id = 'exif-rotation-image'

      // Wait for image to load:
      await expect
        .poll(
          () => browser.evaluate(`document.getElementById(${JSON.stringify(id)}).naturalWidth`),
          { timeout: 3_000 }
        )
        .not.toBe(0)

      await wait(500)

      const computedWidth = await getComputed(browser, id, 'width')
      const computedHeight = await getComputed(browser, id, 'height')
      expect(getRatio(computedHeight, computedWidth)).toBeCloseTo(0.75, 1)
    })

    test('should create images folder in static/media for edge runtime', async () => {
      const files = await listClientChunks(join(next.testDir, '.next'))
      expect(files).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^static\/(immutable\/)?media\/small\.\w+\.jpg$/),
        ])
      )
    })
  }

  test('should have data url placeholder when enabled', async () => {
    const html = await renderHTML(next, '/data-url-placeholder')
    const $html = cheerio.load(html)

    $html('noscript > img').attr('id', 'unused')

    expect($html('#data-url-placeholder-raw')[0].attribs.style).toContain(
      `color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml;base64,Cjxzdmcgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIHZlcnNpb249IjEuMSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIiB4bWxuczp4bGluaz0iaHR0cDovL3d3dy53My5vcmcvMTk5OS94bGluayI+CiAgPGRlZnM+CiAgICA8bGluZWFyR3JhZGllbnQgaWQ9ImciPgogICAgICA8c3RvcCBzdG9wLWNvbG9yPSIjMzMzIiBvZmZzZXQ9IjIwJSIgLz4KICAgICAgPHN0b3Agc3RvcC1jb2xvcj0iIzIyMiIgb2Zmc2V0PSI1MCUiIC8+CiAgICAgIDxzdG9wIHN0b3AtY29sb3I9IiMzMzMiIG9mZnNldD0iNzAlIiAvPgogICAgPC9saW5lYXJHcmFkaWVudD4KICA8L2RlZnM+CiAgPHJlY3Qgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIGZpbGw9IiMzMzMiIC8+CiAgPHJlY3QgaWQ9InIiIHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiBmaWxsPSJ1cmwoI2cpIiAvPgogIDxhbmltYXRlIHhsaW5rOmhyZWY9IiNyIiBhdHRyaWJ1dGVOYW1lPSJ4IiBmcm9tPSItMjAwIiB0bz0iMjAwIiBkdXI9IjFzIiByZXBlYXRDb3VudD0iaW5kZWZpbml0ZSIgIC8+Cjwvc3ZnPg==")`
    )

    expect($html('#data-url-placeholder-with-lazy')[0].attribs.style).toContain(
      `color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml;base64,Cjxzdmcgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIHZlcnNpb249IjEuMSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIiB4bWxuczp4bGluaz0iaHR0cDovL3d3dy53My5vcmcvMTk5OS94bGluayI+CiAgPGRlZnM+CiAgICA8bGluZWFyR3JhZGllbnQgaWQ9ImciPgogICAgICA8c3RvcCBzdG9wLWNvbG9yPSIjMzMzIiBvZmZzZXQ9IjIwJSIgLz4KICAgICAgPHN0b3Agc3RvcC1jb2xvcj0iIzIyMiIgb2Zmc2V0PSI1MCUiIC8+CiAgICAgIDxzdG9wIHN0b3AtY29sb3I9IiMzMzMiIG9mZnNldD0iNzAlIiAvPgogICAgPC9saW5lYXJHcmFkaWVudD4KICA8L2RlZnM+CiAgPHJlY3Qgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIGZpbGw9IiMzMzMiIC8+CiAgPHJlY3QgaWQ9InIiIHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiBmaWxsPSJ1cmwoI2cpIiAvPgogIDxhbmltYXRlIHhsaW5rOmhyZWY9IiNyIiBhdHRyaWJ1dGVOYW1lPSJ4IiBmcm9tPSItMjAwIiB0bz0iMjAwIiBkdXI9IjFzIiByZXBlYXRDb3VudD0iaW5kZWZpbml0ZSIgIC8+Cjwvc3ZnPg==")`
    )
  })

  test('should remove data url placeholder after image loads', async ({ browser }) => {
    await openPage(browser, next, '/data-url-placeholder')
    await expect
      .poll(() => getComputedStyle(browser, 'data-url-placeholder-raw', 'background-image'), {
        timeout: 3_000,
      })
      .toBe('none')
    expect(
      await getComputedStyle(browser, 'data-url-placeholder-with-lazy', 'background-image')
    ).toBe(
      `url("data:image/svg+xml;base64,Cjxzdmcgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIHZlcnNpb249IjEuMSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIiB4bWxuczp4bGluaz0iaHR0cDovL3d3dy53My5vcmcvMTk5OS94bGluayI+CiAgPGRlZnM+CiAgICA8bGluZWFyR3JhZGllbnQgaWQ9ImciPgogICAgICA8c3RvcCBzdG9wLWNvbG9yPSIjMzMzIiBvZmZzZXQ9IjIwJSIgLz4KICAgICAgPHN0b3Agc3RvcC1jb2xvcj0iIzIyMiIgb2Zmc2V0PSI1MCUiIC8+CiAgICAgIDxzdG9wIHN0b3AtY29sb3I9IiMzMzMiIG9mZnNldD0iNzAlIiAvPgogICAgPC9saW5lYXJHcmFkaWVudD4KICA8L2RlZnM+CiAgPHJlY3Qgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIGZpbGw9IiMzMzMiIC8+CiAgPHJlY3QgaWQ9InIiIHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiBmaWxsPSJ1cmwoI2cpIiAvPgogIDxhbmltYXRlIHhsaW5rOmhyZWY9IiNyIiBhdHRyaWJ1dGVOYW1lPSJ4IiBmcm9tPSItMjAwIiB0bz0iMjAwIiBkdXI9IjFzIiByZXBlYXRDb3VudD0iaW5kZWZpbml0ZSIgIC8+Cjwvc3ZnPg==")`
    )

    await browser.evaluate('document.getElementById("spacer").remove()')

    await expect
      .poll(() => getComputedStyle(browser, 'data-url-placeholder-with-lazy', 'background-image'), {
        timeout: 3_000,
      })
      .toBe('none')
  })

  test('should render correct objectFit when data url placeholder and fill', async () => {
    const html = await renderHTML(next, '/fill-data-url-placeholder')
    const $ = cheerio.load(html)

    expect($('#data-url-placeholder-fit-cover')[0].attribs.style).toBe(
      `position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;object-fit:cover;color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml;base64,Cjxzdmcgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIHZlcnNpb249IjEuMSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIiB4bWxuczp4bGluaz0iaHR0cDovL3d3dy53My5vcmcvMTk5OS94bGluayI+CiAgPGRlZnM+CiAgICA8bGluZWFyR3JhZGllbnQgaWQ9ImciPgogICAgICA8c3RvcCBzdG9wLWNvbG9yPSIjMzMzIiBvZmZzZXQ9IjIwJSIgLz4KICAgICAgPHN0b3Agc3RvcC1jb2xvcj0iIzIyMiIgb2Zmc2V0PSI1MCUiIC8+CiAgICAgIDxzdG9wIHN0b3AtY29sb3I9IiMzMzMiIG9mZnNldD0iNzAlIiAvPgogICAgPC9saW5lYXJHcmFkaWVudD4KICA8L2RlZnM+CiAgPHJlY3Qgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIGZpbGw9IiMzMzMiIC8+CiAgPHJlY3QgaWQ9InIiIHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiBmaWxsPSJ1cmwoI2cpIiAvPgogIDxhbmltYXRlIHhsaW5rOmhyZWY9IiNyIiBhdHRyaWJ1dGVOYW1lPSJ4IiBmcm9tPSItMjAwIiB0bz0iMjAwIiBkdXI9IjFzIiByZXBlYXRDb3VudD0iaW5kZWZpbml0ZSIgIC8+Cjwvc3ZnPg==")`
    )

    expect($('#data-url-placeholder-fit-contain')[0].attribs.style).toBe(
      `position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;object-fit:contain;color:transparent;background-size:contain;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml;base64,Cjxzdmcgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIHZlcnNpb249IjEuMSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIiB4bWxuczp4bGluaz0iaHR0cDovL3d3dy53My5vcmcvMTk5OS94bGluayI+CiAgPGRlZnM+CiAgICA8bGluZWFyR3JhZGllbnQgaWQ9ImciPgogICAgICA8c3RvcCBzdG9wLWNvbG9yPSIjMzMzIiBvZmZzZXQ9IjIwJSIgLz4KICAgICAgPHN0b3Agc3RvcC1jb2xvcj0iIzIyMiIgb2Zmc2V0PSI1MCUiIC8+CiAgICAgIDxzdG9wIHN0b3AtY29sb3I9IiMzMzMiIG9mZnNldD0iNzAlIiAvPgogICAgPC9saW5lYXJHcmFkaWVudD4KICA8L2RlZnM+CiAgPHJlY3Qgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIGZpbGw9IiMzMzMiIC8+CiAgPHJlY3QgaWQ9InIiIHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiBmaWxsPSJ1cmwoI2cpIiAvPgogIDxhbmltYXRlIHhsaW5rOmhyZWY9IiNyIiBhdHRyaWJ1dGVOYW1lPSJ4IiBmcm9tPSItMjAwIiB0bz0iMjAwIiBkdXI9IjFzIiByZXBlYXRDb3VudD0iaW5kZWZpbml0ZSIgIC8+Cjwvc3ZnPg==")`
    )

    expect($('#data-url-placeholder-fit-fill')[0].attribs.style).toBe(
      `position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;object-fit:fill;color:transparent;background-size:100% 100%;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml;base64,Cjxzdmcgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIHZlcnNpb249IjEuMSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIiB4bWxuczp4bGluaz0iaHR0cDovL3d3dy53My5vcmcvMTk5OS94bGluayI+CiAgPGRlZnM+CiAgICA8bGluZWFyR3JhZGllbnQgaWQ9ImciPgogICAgICA8c3RvcCBzdG9wLWNvbG9yPSIjMzMzIiBvZmZzZXQ9IjIwJSIgLz4KICAgICAgPHN0b3Agc3RvcC1jb2xvcj0iIzIyMiIgb2Zmc2V0PSI1MCUiIC8+CiAgICAgIDxzdG9wIHN0b3AtY29sb3I9IiMzMzMiIG9mZnNldD0iNzAlIiAvPgogICAgPC9saW5lYXJHcmFkaWVudD4KICA8L2RlZnM+CiAgPHJlY3Qgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIGZpbGw9IiMzMzMiIC8+CiAgPHJlY3QgaWQ9InIiIHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiBmaWxsPSJ1cmwoI2cpIiAvPgogIDxhbmltYXRlIHhsaW5rOmhyZWY9IiNyIiBhdHRyaWJ1dGVOYW1lPSJ4IiBmcm9tPSItMjAwIiB0bz0iMjAwIiBkdXI9IjFzIiByZXBlYXRDb3VudD0iaW5kZWZpbml0ZSIgIC8+Cjwvc3ZnPg==")`
    )
  })

  test('should have blurry placeholder when enabled', async () => {
    const html = await renderHTML(next, '/blurry-placeholder')
    const $html = cheerio.load(html)

    $html('noscript > img').attr('id', 'unused')

    expect($html('#blurry-placeholder-raw')[0].attribs.style).toContain(
      `color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400'%3E%3Cfilter id='b' color-interpolation-filters='sRGB'%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3CfeColorMatrix values='1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 100 -1' result='s'/%3E%3CfeFlood x='0' y='0' width='100%25' height='100%25'/%3E%3CfeComposite operator='out' in='s'/%3E%3CfeComposite in2='SourceGraphic'/%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3C/filter%3E%3Cimage width='100%25' height='100%25' x='0' y='0' preserveAspectRatio='none' style='filter: url(%23b);' href='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8P4nhDwAGuAKPn6cicwAAAABJRU5ErkJggg=='/%3E%3C/svg%3E")`
    )

    expect($html('#blurry-placeholder-with-lazy')[0].attribs.style).toContain(
      `color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400'%3E%3Cfilter id='b' color-interpolation-filters='sRGB'%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3CfeColorMatrix values='1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 100 -1' result='s'/%3E%3CfeFlood x='0' y='0' width='100%25' height='100%25'/%3E%3CfeComposite operator='out' in='s'/%3E%3CfeComposite in2='SourceGraphic'/%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3C/filter%3E%3Cimage width='100%25' height='100%25' x='0' y='0' preserveAspectRatio='none' style='filter: url(%23b);' href='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mO0/8/wBwAE/wI85bEJ6gAAAABJRU5ErkJggg=='/%3E%3C/svg%3E")`
    )
  })

  test('should remove blurry placeholder after image loads', async ({ browser }) => {
    await openPage(browser, next, '/blurry-placeholder')
    await expect
      .poll(() => getComputedStyle(browser, 'blurry-placeholder-raw', 'background-image'), {
        timeout: 3_000,
      })
      .toBe('none')
    expect(
      await getComputedStyle(browser, 'blurry-placeholder-with-lazy', 'background-image')
    ).toBe(
      `url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400'%3E%3Cfilter id='b' color-interpolation-filters='sRGB'%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3CfeColorMatrix values='1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 100 -1' result='s'/%3E%3CfeFlood x='0' y='0' width='100%25' height='100%25'/%3E%3CfeComposite operator='out' in='s'/%3E%3CfeComposite in2='SourceGraphic'/%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3C/filter%3E%3Cimage width='100%25' height='100%25' x='0' y='0' preserveAspectRatio='none' style='filter: url(%23b);' href='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mO0/8/wBwAE/wI85bEJ6gAAAABJRU5ErkJggg=='/%3E%3C/svg%3E")`
    )

    await browser.evaluate('document.getElementById("spacer").remove()')

    await expect
      .poll(() => getComputedStyle(browser, 'blurry-placeholder-with-lazy', 'background-image'), {
        timeout: 3_000,
      })
      .toBe('none')
  })

  test('should render correct objectFit when blurDataURL and fill', async () => {
    const html = await renderHTML(next, '/fill-blur')
    const $ = cheerio.load(html)

    expect($('#fit-cover')[0].attribs.style).toBe(
      `position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;object-fit:cover;color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' %3E%3Cfilter id='b' color-interpolation-filters='sRGB'%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3CfeColorMatrix values='1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 100 -1' result='s'/%3E%3CfeFlood x='0' y='0' width='100%25' height='100%25'/%3E%3CfeComposite operator='out' in='s'/%3E%3CfeComposite in2='SourceGraphic'/%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3C/filter%3E%3Cimage width='100%25' height='100%25' x='0' y='0' preserveAspectRatio='xMidYMid slice' style='filter: url(%23b);' href='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAFCAAAAABd+vKJAAAANklEQVR42mNg4GRwdWBgZ2BgUGI4dYhBmYFBgiHy308PBlEGKYbr//9fYJBlYDBYv3nzGkUGANGMDBq2MCnBAAAAAElFTkSuQmCC'/%3E%3C/svg%3E")`
    )

    expect($('#fit-contain')[0].attribs.style).toBe(
      `position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;object-fit:contain;color:transparent;background-size:contain;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' %3E%3Cfilter id='b' color-interpolation-filters='sRGB'%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3CfeColorMatrix values='1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 100 -1' result='s'/%3E%3CfeFlood x='0' y='0' width='100%25' height='100%25'/%3E%3CfeComposite operator='out' in='s'/%3E%3CfeComposite in2='SourceGraphic'/%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3C/filter%3E%3Cimage width='100%25' height='100%25' x='0' y='0' preserveAspectRatio='xMidYMid' style='filter: url(%23b);' href='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAFCAAAAABd+vKJAAAANklEQVR42mNg4GRwdWBgZ2BgUGI4dYhBmYFBgiHy308PBlEGKYbr//9fYJBlYDBYv3nzGkUGANGMDBq2MCnBAAAAAElFTkSuQmCC'/%3E%3C/svg%3E")`
    )

    expect($('#fit-fill')[0].attribs.style).toBe(
      `position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;object-fit:fill;color:transparent;background-size:100% 100%;background-position:50% 50%;background-repeat:no-repeat;background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' %3E%3Cfilter id='b' color-interpolation-filters='sRGB'%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3CfeColorMatrix values='1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 100 -1' result='s'/%3E%3CfeFlood x='0' y='0' width='100%25' height='100%25'/%3E%3CfeComposite operator='out' in='s'/%3E%3CfeComposite in2='SourceGraphic'/%3E%3CfeGaussianBlur stdDeviation='20'/%3E%3C/filter%3E%3Cimage width='100%25' height='100%25' x='0' y='0' preserveAspectRatio='none' style='filter: url(%23b);' href='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAFCAAAAABd+vKJAAAANklEQVR42mNg4GRwdWBgZ2BgUGI4dYhBmYFBgiHy308PBlEGKYbr//9fYJBlYDBYv3nzGkUGANGMDBq2MCnBAAAAAElFTkSuQmCC'/%3E%3C/svg%3E")`
    )
  })

  test('should be valid HTML', async ({ browser }) => {
    await openPage(browser, next, '/valid-html-w3c')
    await wait(1000)
    expect(await browser.evaluate(`!!document.querySelector('img')`)).toBeTruthy()
    const url = await browser.url()
    const result = (await validateHTML({
      url,
      format: 'json',
      isLocal: true,
      validator: 'whatwg',
    })) as any
    expect(result.isValid).toBe(true)
    expect(result.errors).toEqual([])
  })
})
