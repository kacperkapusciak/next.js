// Ported from test/e2e/next-image-new/app-dir/app-dir.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  attribute,
  attributesOfAll,
  deploymentQueries,
  element,
  getImageUrls,
  logMessages,
  renderHTML,
} from '../image.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely inspects local build artifacts that deploy tests do not expose.
test.describe('Image Component App Dir Tests', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/app-dir/app-dir.test.ts',
    setup: { disableAutoSkewProtection: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let dpl: string
  test.beforeAll(() => {
    ;({ dpl } = deploymentQueries(next))
  })

  test('should load the images', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect
      .poll(() => browser.evaluate(`document.getElementById('basic-image').naturalWidth`), {
        timeout: 3_000,
      })
      .not.toBe(0)

    await expect
      .poll(() => getImageUrls(browser, next))
      .toContain(`${next.url}/_next/image?url=%2Ftest.jpg&w=828&q=75${dpl}`)
  })

  test('should preload priority images', async ({ browser }) => {
    await openPage(browser, next, '/priority', { recordLogs: true })

    await expect
      .poll(() => browser.evaluate(`document.getElementById('basic-image').naturalWidth`), {
        timeout: 3_000,
      })
      .not.toBe(0)

    const entries = await attributesOfAll(browser, 'link[rel=preload][as=image]', [
      'fetchpriority',
      'imagesrcset',
      'imagesizes',
      'crossorigin',
      'referrerpolicy',
    ])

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
    expect(await attribute(browser, '#basic-image', 'loading')).toBe(null)
    expect(await attribute(browser, '#load-eager', 'loading')).toBe('eager')
    expect(await attribute(browser, '#responsive1', 'loading')).toBe(null)
    expect(await attribute(browser, '#responsive2', 'loading')).toBe(null)

    // When priority={true}, we should not set fetchpriority="high"
    expect(await attribute(browser, '#basic-image', 'fetchpriority')).toBe(null)
    expect(await attribute(browser, '#load-eager', 'fetchpriority')).toBe(null)
    expect(await attribute(browser, '#responsive1', 'fetchpriority')).toBe(null)
    expect(await attribute(browser, '#responsive2', 'fetchpriority')).toBe(null)

    // Setting fetchPriority="low" directly should pass-through to <img>
    expect(await attribute(browser, '#pri-low', 'fetchpriority')).toBe('low')
    expect(await attribute(browser, '#pri-low', 'loading')).toBe('lazy')

    expect(await attribute(browser, '#belowthefold', 'fetchpriority')).toBe(null)
    expect(await attribute(browser, '#belowthefold', 'loading')).toBe(null)

    const warnings = (await logMessages(browser)).join('\n')
    expect(warnings).not.toMatch(/was detected as the Largest Contentful Paint/gm)
    expect(warnings).not.toMatch(/React does not recognize the (.+) prop/gm)
  })

  test('should only preload new candidates after a responsive image loads', async ({ browser }) => {
    await openPage(browser, next, '/resize-preload')
    const hints = async () =>
      browser.evaluate(() =>
        Array.from(document.querySelectorAll('link[rel="preload"][as="image"]')).map((link) => [
          link.getAttribute('imagesrcset'),
          link.getAttribute('imagesizes'),
        ])
      )

    await browser.evaluate(async () => {
      await document.querySelector('img')!.decode()
      return null
    })
    const originalSet = await attribute(browser, 'img', 'srcset')
    expect(await hints()).toEqual([[originalSet, '1000px']])

    await (await element(browser, 'button:first-of-type')).click()
    await element(browser, 'img')
    await expect.poll(() => attribute(browser, 'img', 'sizes'), { timeout: 3_000 }).toBe('100px')
    expect(await hints()).toEqual([[originalSet, '1000px']])

    await (await element(browser, 'button:last-of-type')).click()
    await expect(async () => {
      const nextSet = await attribute(browser, 'img', 'srcset')
      expect(nextSet).not.toBe(originalSet)
      expect(await hints()).toContain([nextSet, '100px'])
    }).toPass({ timeout: 3_000 })
  })

  test('should work with preload prop', async ({ browser }) => {
    await openPage(browser, next, '/preload', { recordLogs: true })

    await expect
      .poll(() => browser.evaluate(`document.getElementById('basic-image').naturalWidth`), {
        timeout: 3_000,
      })
      .not.toBe(0)

    const entries = await attributesOfAll(browser, 'link[rel=preload][as=image]', [
      'fetchpriority',
      'imagesrcset',
      'imagesizes',
      'crossorigin',
      'referrerpolicy',
    ])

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
    expect(await attribute(browser, '#basic-image', 'loading')).toBe(null)
    expect(await attribute(browser, '#load-eager', 'loading')).toBe('eager')
    expect(await attribute(browser, '#responsive1', 'loading')).toBe(null)
    expect(await attribute(browser, '#responsive2', 'loading')).toBe(null)

    // When preload={true}, we should not set fetchpriority="high"
    expect(await attribute(browser, '#basic-image', 'fetchpriority')).toBe(null)
    expect(await attribute(browser, '#load-eager', 'fetchpriority')).toBe(null)
    expect(await attribute(browser, '#responsive1', 'fetchpriority')).toBe(null)
    expect(await attribute(browser, '#responsive2', 'fetchpriority')).toBe(null)

    // Setting fetchPriority="low" directly should pass-through to <img>
    expect(await attribute(browser, '#pri-low', 'fetchpriority')).toBe('low')
    expect(await attribute(browser, '#pri-low', 'loading')).toBe('lazy')

    expect(await attribute(browser, '#belowthefold', 'fetchpriority')).toBe(null)
    expect(await attribute(browser, '#belowthefold', 'loading')).toBe(null)

    const warnings = (await logMessages(browser)).join('\n')
    expect(warnings).not.toMatch(/was detected as the Largest Contentful Paint/gm)
    expect(warnings).not.toMatch(
      'using next/legacy/image which is deprecated and will be removed in a future version'
    )
    expect(warnings).not.toMatch(/React does not recognize the (.+) prop/gm)
  })

  test('should not pass through user-provided srcset (causing a flash)', async () => {
    const html = await renderHTML(next, '/drop-srcset')
    const $html = cheerio.load(html)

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
      const warnings = (await logMessages(browser)).join('\n')
      expect(warnings).toMatch(
        /Image with src "(.*)" is using deprecated "onLoadingComplete" property/gm
      )
    }
  })

  test('should callback native onLoad with sythetic event', async ({ browser }) => {
    await openPage(browser, next, '/on-load')

    await browser.evaluate(`document.getElementById("footer").scrollIntoView({behavior: "smooth"})`)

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

  test('should call callback ref cleanups when unmounting', async ({ browser }) => {
    await openPage(browser, next, '/ref-cleanup', { recordLogs: true })
    const getLogs = () => logMessages(browser)

    await expect(async () => {
      expect(await getLogs()).toContain('callback ref was cleaned up')
    }).toPass({ timeout: 3_000 })

    expect(await getLogs()).not.toContain(
      'callback refs that returned a cleanup should never be called with null'
    )
  })
})
