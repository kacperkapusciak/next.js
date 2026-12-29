// Ported from test/e2e/next-image-new/default/default.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'
import { readAttribute, render$ } from '../../element-reads.util.ts'

const { getDeploymentId } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

// Deploy mode exclusion: This suite reads local build artifacts that deployments do not expose.
// Image URL assertions assume local-relative `/_next/image?url=...`
// paths and access to `.next/static` on disk; deploy mode rewrites URLs
// through the Vercel hostname and has no on-disk `.next/`.
test.describe('Image Component Default Tests', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/default/default.test.ts',
    setup: { disableAutoSkewProtection: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let dpl: string
  let assetDpl: string
  test.beforeAll(() => {
    dpl = getDeploymentId(next.testDir, isNextDev).getDeploymentIdQuery(true)
    assetDpl = getDeploymentId(next.testDir, isNextDev).getAssetQuery(true)
  })

  // Reads the `next/head` image preload links from the server-rendered HTML.
  // next/head removes them from the DOM once the image has loaded.
  async function getImagePreloads(path: string) {
    const $ = await render$(next, path)
    return $('head link[rel=preload][as=image]')
      .toArray()
      .map((link) => {
        const attr = (name: string) => $(link).attr(name) ?? ''
        return {
          fetchpriority: attr('fetchpriority'),
          imagesrcset: attr('imagesrcset'),
          imagesizes: attr('imagesizes'),
          crossorigin: attr('crossorigin'),
          referrerpolicy: attr('referrerpolicy'),
        }
      })
  }

  async function getImageUrls(browser: Browser) {
    const sources = await browser.evaluate(() =>
      [...document.querySelectorAll('img')].map((image) => image.getAttribute('src') || '')
    )
    return sources.map((source) => new URL(source, next.url).toString())
  }

  test('should load the images', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect
      .poll(() => browser.evaluate(`document.getElementById('basic-image').naturalWidth`), {
        timeout: 3_000,
      })
      .not.toBe(0)

    expect(await getImageUrls(browser)).toContain(
      `${next.url}/_next/image?url=%2Ftest.jpg&w=828&q=75${dpl}`
    )
  })

  test('should preload priority images', async ({ browser }) => {
    await openPage(browser, next, '/priority', { recordLogs: true })

    await expect
      .poll(() => browser.evaluate(`document.getElementById('basic-image').naturalWidth`), {
        timeout: 3_000,
      })
      .not.toBe(0)

    const entries = await getImagePreloads('/priority')

    expect(
      entries.find(
        (item) =>
          item.imagesrcset ===
          `/_next/image?url=%2Ftest.webp&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.webp&w=828&q=75${dpl} 2x`
      )
    ).toEqual({
      fetchpriority: '',
      imagesizes: '',
      imagesrcset: `/_next/image?url=%2Ftest.webp&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.webp&w=828&q=75${dpl} 2x`,
      crossorigin: 'use-credentials',
      referrerpolicy: '',
    })

    expect(
      entries.find(
        (item) =>
          item.imagesrcset ===
          `/_next/image?url=%2Fwide.png&w=640&q=75${dpl} 640w, /_next/image?url=%2Fwide.png&w=750&q=75${dpl} 750w, /_next/image?url=%2Fwide.png&w=828&q=75${dpl} 828w, /_next/image?url=%2Fwide.png&w=1080&q=75${dpl} 1080w, /_next/image?url=%2Fwide.png&w=1200&q=75${dpl} 1200w, /_next/image?url=%2Fwide.png&w=1920&q=75${dpl} 1920w, /_next/image?url=%2Fwide.png&w=2048&q=75${dpl} 2048w, /_next/image?url=%2Fwide.png&w=3840&q=75${dpl} 3840w`
      )
    ).toEqual({
      fetchpriority: '',
      imagesizes: '100vw',
      imagesrcset: `/_next/image?url=%2Fwide.png&w=640&q=75${dpl} 640w, /_next/image?url=%2Fwide.png&w=750&q=75${dpl} 750w, /_next/image?url=%2Fwide.png&w=828&q=75${dpl} 828w, /_next/image?url=%2Fwide.png&w=1080&q=75${dpl} 1080w, /_next/image?url=%2Fwide.png&w=1200&q=75${dpl} 1200w, /_next/image?url=%2Fwide.png&w=1920&q=75${dpl} 1920w, /_next/image?url=%2Fwide.png&w=2048&q=75${dpl} 2048w, /_next/image?url=%2Fwide.png&w=3840&q=75${dpl} 3840w`,
      crossorigin: '',
      referrerpolicy: '',
    })

    expect(
      entries.find(
        (item) =>
          item.imagesrcset ===
          `/_next/image?url=%2Ftest.png&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.png&w=828&q=75${dpl} 2x`
      )
    ).toEqual({
      fetchpriority: '',
      imagesizes: '',
      imagesrcset: `/_next/image?url=%2Ftest.png&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.png&w=828&q=75${dpl} 2x`,
      crossorigin: '',
      referrerpolicy: 'no-referrer',
    })

    expect(
      entries.find(
        (item) =>
          item.imagesrcset ===
          `/_next/image?url=%2Ftest.tiff&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.tiff&w=828&q=75${dpl} 2x`
      )
    ).toEqual({
      fetchpriority: '',
      imagesizes: '',
      imagesrcset: `/_next/image?url=%2Ftest.tiff&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.tiff&w=828&q=75${dpl} 2x`,
      crossorigin: '',
      referrerpolicy: '',
    })

    // When priority={true}, we should _not_ set loading="lazy"
    expect(await readAttribute(browser, '#basic-image', 'loading')).toBe(null)
    expect(await readAttribute(browser, '#load-eager', 'loading')).toBe('eager')
    expect(await readAttribute(browser, '#responsive1', 'loading')).toBe(null)
    expect(await readAttribute(browser, '#responsive2', 'loading')).toBe(null)

    // When priority={true}, we not should set fetchpriority="high"
    expect(await readAttribute(browser, '#basic-image', 'fetchpriority')).toBe(null)
    expect(await readAttribute(browser, '#load-eager', 'fetchpriority')).toBe(null)
    expect(await readAttribute(browser, '#responsive1', 'fetchpriority')).toBe(null)
    expect(await readAttribute(browser, '#responsive2', 'fetchpriority')).toBe(null)

    // Setting fetchPriority="low" directly should pass-through to <img>
    expect(await readAttribute(browser, '#pri-low', 'fetchpriority')).toBe('low')
    expect(await readAttribute(browser, '#pri-low', 'loading')).toBe('lazy')

    expect(await readAttribute(browser, '#belowthefold', 'fetchpriority')).toBe(null)
    expect(await readAttribute(browser, '#belowthefold', 'loading')).toBe(null)

    const warnings = (await browserLogs(browser)).map((log) => log.message).join('\n')
    expect(warnings).not.toMatch(/was detected as the Largest Contentful Paint/gm)
    expect(warnings).not.toMatch(/React does not recognize the (.+) prop/gm)
  })

  test('should work with preload prop', async ({ browser }) => {
    await openPage(browser, next, '/preload', { recordLogs: true })

    await expect
      .poll(() => browser.evaluate(`document.getElementById('basic-image').naturalWidth`), {
        timeout: 3_000,
      })
      .not.toBe(0)

    const entries = await getImagePreloads('/preload')

    expect(
      entries.find(
        (item) =>
          item.imagesrcset ===
          `/_next/image?url=%2Ftest.webp&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.webp&w=828&q=75${dpl} 2x`
      )
    ).toEqual({
      fetchpriority: '',
      imagesizes: '',
      imagesrcset: `/_next/image?url=%2Ftest.webp&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.webp&w=828&q=75${dpl} 2x`,
      crossorigin: 'use-credentials',
      referrerpolicy: '',
    })

    expect(
      entries.find(
        (item) =>
          item.imagesrcset ===
          `/_next/image?url=%2Fwide.png&w=640&q=75${dpl} 640w, /_next/image?url=%2Fwide.png&w=750&q=75${dpl} 750w, /_next/image?url=%2Fwide.png&w=828&q=75${dpl} 828w, /_next/image?url=%2Fwide.png&w=1080&q=75${dpl} 1080w, /_next/image?url=%2Fwide.png&w=1200&q=75${dpl} 1200w, /_next/image?url=%2Fwide.png&w=1920&q=75${dpl} 1920w, /_next/image?url=%2Fwide.png&w=2048&q=75${dpl} 2048w, /_next/image?url=%2Fwide.png&w=3840&q=75${dpl} 3840w`
      )
    ).toEqual({
      fetchpriority: '',
      imagesizes: '100vw',
      imagesrcset: `/_next/image?url=%2Fwide.png&w=640&q=75${dpl} 640w, /_next/image?url=%2Fwide.png&w=750&q=75${dpl} 750w, /_next/image?url=%2Fwide.png&w=828&q=75${dpl} 828w, /_next/image?url=%2Fwide.png&w=1080&q=75${dpl} 1080w, /_next/image?url=%2Fwide.png&w=1200&q=75${dpl} 1200w, /_next/image?url=%2Fwide.png&w=1920&q=75${dpl} 1920w, /_next/image?url=%2Fwide.png&w=2048&q=75${dpl} 2048w, /_next/image?url=%2Fwide.png&w=3840&q=75${dpl} 3840w`,
      crossorigin: '',
      referrerpolicy: '',
    })

    expect(
      entries.find(
        (item) =>
          item.imagesrcset ===
          `/_next/image?url=%2Ftest.png&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.png&w=828&q=75${dpl} 2x`
      )
    ).toEqual({
      fetchpriority: '',
      imagesizes: '',
      imagesrcset: `/_next/image?url=%2Ftest.png&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.png&w=828&q=75${dpl} 2x`,
      crossorigin: '',
      referrerpolicy: 'no-referrer',
    })

    expect(
      entries.find(
        (item) =>
          item.imagesrcset ===
          `/_next/image?url=%2Ftest.tiff&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.tiff&w=828&q=75${dpl} 2x`
      )
    ).toEqual({
      fetchpriority: '',
      imagesizes: '',
      imagesrcset: `/_next/image?url=%2Ftest.tiff&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.tiff&w=828&q=75${dpl} 2x`,
      crossorigin: '',
      referrerpolicy: '',
    })

    // When preload={true}, we should _not_ set loading="lazy"
    expect(await readAttribute(browser, '#basic-image', 'loading')).toBe(null)
    expect(await readAttribute(browser, '#load-eager', 'loading')).toBe('eager')
    expect(await readAttribute(browser, '#responsive1', 'loading')).toBe(null)
    expect(await readAttribute(browser, '#responsive2', 'loading')).toBe(null)

    // When preload={true}, we not should set fetchpriority="high"
    expect(await readAttribute(browser, '#basic-image', 'fetchpriority')).toBe(null)
    expect(await readAttribute(browser, '#load-eager', 'fetchpriority')).toBe(null)
    expect(await readAttribute(browser, '#responsive1', 'fetchpriority')).toBe(null)
    expect(await readAttribute(browser, '#responsive2', 'fetchpriority')).toBe(null)

    // Setting fetchPriority="low" directly should pass-through to <img>
    expect(await readAttribute(browser, '#pri-low', 'fetchpriority')).toBe('low')
    expect(await readAttribute(browser, '#pri-low', 'loading')).toBe('lazy')

    expect(await readAttribute(browser, '#belowthefold', 'fetchpriority')).toBe(null)
    expect(await readAttribute(browser, '#belowthefold', 'loading')).toBe(null)

    const warnings = (await browserLogs(browser)).map((log) => log.message).join('\n')
    expect(warnings).not.toMatch(/was detected as the Largest Contentful Paint/gm)
    expect(warnings).not.toMatch(/React does not recognize the (.+) prop/gm)
  })

  test('should not pass through user-provided srcset (causing a flash)', async () => {
    const $html = await render$(next, '/drop-srcset')

    const els = $html('img').toArray()
    expect(els.length).toBe(1)

    const [el] = els

    expect(el.attribs.src).not.toBe('/truck.jpg')
    expect(el.attribs.srcset).not.toBe('/truck375.jpg 375w, /truck640.jpg 640w, /truck.jpg')
    expect(el.attribs.srcSet).not.toBe('/truck375.jpg 375w, /truck640.jpg 640w, /truck.jpg')
  })

  test('should update the image on src change', async ({ browser }) => {
    await openPage(browser, next, '/update')

    await expect
      .poll(() => browser.evaluate(`document.getElementById("update-image").src`), {
        timeout: 3_000,
      })
      .toMatch(/test\.jpg/)

    await browser.evaluate(`document.getElementById("toggle").click()`)

    await expect
      .poll(() => browser.evaluate(`document.getElementById("update-image").src`), {
        timeout: 3_000,
      })
      .toMatch(/test\.png/)
  })

  test('should callback onLoadingComplete when image is fully loaded', async ({ browser }) => {
    await openPage(browser, next, '/on-loading-complete', { recordLogs: true })

    await browser.evaluate(`document.getElementById("footer").scrollIntoView({behavior: "smooth"})`)

    await expect
      .poll(() => browser.evaluate(`document.getElementById("img1").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test(.*)jpg/)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img2").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test(.*).png/)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img3").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test\.svg/)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img4").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test(.*)ico/)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg1").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded 1 img1 with dimensions 128x128')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg2").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded 1 img2 with dimensions 400x400')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg3").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded 1 img3 with dimensions 400x400')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg4").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded 1 img4 with dimensions 32x32')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg5").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded 1 img5 with dimensions 3x5')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg6").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded 1 img6 with dimensions 3x5')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg7").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded 1 img7 with dimensions 400x400')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg8").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded 1 img8 with dimensions 640x373')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img8").getAttribute("data-nimg")`), {
        timeout: 3_000,
      })
      .toBe('1')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img8").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/wide.png/)
    await browser.evaluate('document.getElementById("toggle").click()')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg8").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded 2 img8 with dimensions 400x300')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img8").getAttribute("data-nimg")`), {
        timeout: 3_000,
      })
      .toBe('1')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img8").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test-rect.jpg/)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg9").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded 1 img9 with dimensions 400x400')

    if (isNextDev) {
      const warnings = (await browserLogs(browser)).map((log) => log.message).join('\n')
      expect(warnings).toMatch(
        /Image with src "(.*)" is using deprecated "onLoadingComplete" property/gm
      )
    }
  })

  test('should callback native onLoad with sythetic event', async ({ browser }) => {
    await openPage(browser, next, '/on-load')

    await browser.evaluate(`document.getElementById("msg1").scrollIntoView({behavior: "smooth"})`)

    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg1").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded img1 with native onLoad, count 1')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg2").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded img2 with native onLoad, count 1')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg3").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded img3 with native onLoad, count 1')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg4").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded img4 with native onLoad, count 1')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg5").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded img5 with native onLoad, count 1')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg6").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded img6 with native onLoad, count 1')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img5").getAttribute("data-nimg")`), {
        timeout: 3_000,
      })
      .toBe('1')

    await browser.evaluate('document.getElementById("toggle").click()')

    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg1").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded img1 with native onLoad, count 2')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg2").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded img2 with native onLoad, count 2')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg3").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded img3 with native onLoad, count 2')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg4").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded img4 with native onLoad, count 2')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg5").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded img5 with native onLoad, count 1')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg6").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded img6 with native onLoad, count 1')

    await expect
      .poll(() => browser.evaluate(`document.getElementById("img1").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test(.*)jpg/)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img2").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test(.*).png/)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img3").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test\.svg/)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img4").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test(.*)ico/)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img5").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/wide.png/)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img6").currentSrc`), {
        timeout: 3_000,
      })
      .toBe(
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mO8ysv7HwAEngHwC+JqOgAAAABJRU5ErkJggg=='
      )
  })

  test('should callback native onError when error occurred while loading image', async ({
    browser,
  }) => {
    await openPage(browser, next, '/on-error')
    await browser.evaluate(`document.getElementById("img1").scrollIntoView({behavior: "smooth"})`)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg1").textContent`), {
        timeout: 3_000,
      })
      .toBe('no error occurred for img1')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img1").style.color`), {
        timeout: 3_000,
      })
      .toBe('transparent')
    await browser.evaluate(`document.getElementById("img2").scrollIntoView({behavior: "smooth"})`)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg2").textContent`), {
        timeout: 3_000,
      })
      .toBe('no error occurred for img2')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img2").style.color`), {
        timeout: 3_000,
      })
      .toBe('transparent')
    await browser.evaluate(`document.getElementById("toggle").click()`)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg2").textContent`), {
        timeout: 3_000,
      })
      .toBe('error occurred while loading img2')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img2").style.color`), {
        timeout: 3_000,
      })
      .toBe('')
  })

  test('should callback native onError even when error before hydration', async ({ browser }) => {
    await openPage(browser, next, '/on-error-before-hydration')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg").textContent`), {
        timeout: 3_000,
      })
      .toBe('error state')
  })

  test('should work with image with blob src', async ({ browser }) => {
    await openPage(browser, next, '/blob')

    await expect
      .poll(() => browser.evaluate(`document.getElementById("blob-image").src`), { timeout: 3_000 })
      .toMatch(/^blob:/)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("blob-image").srcset`), {
        timeout: 3_000,
      })
      .toBe('')
  })

  test('should lazy load with placeholder=blur', async ({ browser }) => {
    await openPage(browser, next, '/placeholder-blur')

    // blur1
    expect(normalizeURL(await readAttribute(browser, '#blur1', 'src'))).toBe(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=75${assetDpl}`
    )
    expect(normalizeURL(await readAttribute(browser, '#blur1', 'srcset'))).toBe(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=640&q=75${assetDpl} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=75${assetDpl} 2x`
    )
    expect(await readAttribute(browser, '#blur1', 'loading')).toBe('lazy')
    expect(await readAttribute(browser, '#blur1', 'sizes')).toBeNull()
    expect(await readAttribute(browser, '#blur1', 'style')).toContain(
      'color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat;'
    )
    expect(await readAttribute(browser, '#blur1', 'height')).toBe('400')
    expect(await readAttribute(browser, '#blur1', 'width')).toBe('400')
    await browser.evaluate(`document.getElementById("blur1").scrollIntoView({behavior: "smooth"})`)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("blur1").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test(.*)jpg/)
    expect(normalizeURL(await readAttribute(browser, '#blur1', 'src'))).toBe(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=75${assetDpl}`
    )
    expect(normalizeURL(await readAttribute(browser, '#blur1', 'srcset'))).toBe(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=640&q=75${assetDpl} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=75${assetDpl} 2x`
    )
    expect(await readAttribute(browser, '#blur1', 'loading')).toBe('lazy')
    expect(await readAttribute(browser, '#blur1', 'sizes')).toBeNull()
    expect(await readAttribute(browser, '#blur1', 'style')).toBe('color: transparent;')
    expect(await readAttribute(browser, '#blur1', 'height')).toBe('400')
    expect(await readAttribute(browser, '#blur1', 'width')).toBe('400')

    // blur2
    expect(normalizeURL(await readAttribute(browser, '#blur2', 'src'))).toBe(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=3840&q=75${assetDpl}`
    )
    expect(normalizeURL(await readAttribute(browser, '#blur2', 'srcset'))).toBe(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=384&q=75${assetDpl} 384w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=640&q=75${assetDpl} 640w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=750&q=75${assetDpl} 750w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=75${assetDpl} 828w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=1080&q=75${assetDpl} 1080w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=1200&q=75${assetDpl} 1200w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=1920&q=75${assetDpl} 1920w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=2048&q=75${assetDpl} 2048w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=3840&q=75${assetDpl} 3840w`
    )
    expect(await readAttribute(browser, '#blur2', 'sizes')).toBe('50vw')
    expect(await readAttribute(browser, '#blur2', 'loading')).toBe('lazy')
    expect(await readAttribute(browser, '#blur2', 'style')).toContain(
      'color:transparent;background-size:cover;background-position:50% 50%;background-repeat:no-repeat'
    )
    expect(await readAttribute(browser, '#blur2', 'height')).toBe('400')
    expect(await readAttribute(browser, '#blur2', 'width')).toBe('400')
    await browser.evaluate(`document.getElementById("blur2").scrollIntoView({behavior: "smooth"})`)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("blur2").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test(.*)png/)
    expect(normalizeURL(await readAttribute(browser, '#blur2', 'src'))).toBe(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=3840&q=75${assetDpl}`
    )
    expect(normalizeURL(await readAttribute(browser, '#blur2', 'srcset'))).toBe(
      `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=384&q=75${assetDpl} 384w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=640&q=75${assetDpl} 640w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=750&q=75${assetDpl} 750w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=75${assetDpl} 828w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=1080&q=75${assetDpl} 1080w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=1200&q=75${assetDpl} 1200w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=1920&q=75${assetDpl} 1920w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=2048&q=75${assetDpl} 2048w, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=3840&q=75${assetDpl} 3840w`
    )
    expect(await readAttribute(browser, '#blur2', 'sizes')).toBe('50vw')
    expect(await readAttribute(browser, '#blur2', 'loading')).toBe('lazy')
    expect(await readAttribute(browser, '#blur2', 'style')).toBe('color: transparent;')
    expect(await readAttribute(browser, '#blur2', 'height')).toBe('400')
    expect(await readAttribute(browser, '#blur2', 'width')).toBe('400')
  })
})

function normalizeURL(text: string | null) {
  return text!
    .replace(/test\.[0-9a-z_-]{4,}\.(png|jpe?g)/g, 'test.HASH.$1')
    .replace(/_next%2Fstatic%2Fimmutable%2F/g, '_next%2Fstatic%2F')
}
