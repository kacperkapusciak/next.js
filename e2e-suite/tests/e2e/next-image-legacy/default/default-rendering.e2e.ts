// Ported from test/e2e/next-image-legacy/default/default-rendering.test.ts
import { setTimeout as wait } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import validateHTML from 'html-validator'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  attribute,
  element,
  getComputed,
  getComputedStyle,
  getRatio,
  getSrc,
  logMessages,
  renderHTML,
} from '../../next-image-new/image.util.ts'

test.describe('Image Component Tests', () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-legacy/default/default-rendering.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let dpl: string
  test.beforeAll(async () => {
    dpl = await next.call<string>('getDeploymentIdQuery', true)
  })

  test('should work when using flexbox', async ({ browser }) => {
    await openPage(browser, next, '/flex')
    await expect
      .poll(() => browser.evaluate(`document.getElementById('basic-image').width`), {
        timeout: 3_000,
      })
      .toBeGreaterThan(0)
  })

  test('should work with layout-fixed so resizing window does not resize image', async ({
    browser,
  }) => {
    await openPage(browser, next, '/layout-fixed')
    const width = 1200
    const height = 700
    const delta = 250
    const id = 'fixed1'

    await element(browser, `#${id}`)
    await expect
      .poll(() => getSrc(browser, next, id), { timeout: 3_000 })
      .toBe(`/_next/image?url=%2Fwide.png&w=3840&q=75${dpl}`)
    expect(await attribute(browser, `#${id}`, 'srcset')).toBe(
      `/_next/image?url=%2Fwide.png&w=1200&q=75${dpl} 1x, /_next/image?url=%2Fwide.png&w=3840&q=75${dpl} 2x`
    )
    expect(await attribute(browser, `#${id}`, 'sizes')).toBeFalsy()
    await browser.setViewport({
      width: width + delta,
      height: height + delta,
    })
    expect(await getComputed(browser, id, 'width')).toBe(width)
    expect(await getComputed(browser, id, 'height')).toBe(height)
    await browser.setViewport({
      width: width - delta,
      height: height - delta,
    })
    expect(await getComputed(browser, id, 'width')).toBe(width)
    expect(await getComputed(browser, id, 'height')).toBe(height)
  })

  test('should work with layout-intrinsic so resizing window maintains image aspect ratio', async ({
    browser,
  }) => {
    await openPage(browser, next, '/layout-intrinsic')
    const width = 1200
    const height = 700
    const delta = 250
    const id = 'intrinsic1'

    await element(browser, `#${id}`)
    await expect
      .poll(() => getSrc(browser, next, id), { timeout: 3_000 })
      .toBe(`/_next/image?url=%2Fwide.png&w=3840&q=75${dpl}`)
    expect(await attribute(browser, `#${id}`, 'srcset')).toBe(
      `/_next/image?url=%2Fwide.png&w=1200&q=75${dpl} 1x, /_next/image?url=%2Fwide.png&w=3840&q=75${dpl} 2x`
    )
    expect(await attribute(browser, `#${id}`, 'sizes')).toBeFalsy()
    await browser.setViewport({
      width: width + delta,
      height: height + delta,
    })
    expect(await getComputed(browser, id, 'width')).toBe(width)
    expect(await getComputed(browser, id, 'height')).toBe(height)
    await browser.setViewport({
      width: width - delta,
      height: height - delta,
    })
    const newWidth = await getComputed(browser, id, 'width')
    const newHeight = await getComputed(browser, id, 'height')
    expect(newWidth).toBeLessThan(width)
    expect(newHeight).toBeLessThan(height)
    expect(getRatio(newWidth, newHeight)).toBeCloseTo(getRatio(width, height), 1)
  })

  test('should work with layout-responsive so resizing window maintains image aspect ratio', async ({
    browser,
  }) => {
    await openPage(browser, next, '/layout-responsive')
    const width = 1200
    const height = 700
    const delta = 250
    const id = 'responsive1'

    await element(browser, `#${id}`)
    await expect
      .poll(() => getSrc(browser, next, id), { timeout: 3_000 })
      .toBe(`/_next/image?url=%2Fwide.png&w=3840&q=75${dpl}`)
    expect(await attribute(browser, `#${id}`, 'srcset')).toBe(
      `/_next/image?url=%2Fwide.png&w=640&q=75${dpl} 640w, /_next/image?url=%2Fwide.png&w=750&q=75${dpl} 750w, /_next/image?url=%2Fwide.png&w=828&q=75${dpl} 828w, /_next/image?url=%2Fwide.png&w=1080&q=75${dpl} 1080w, /_next/image?url=%2Fwide.png&w=1200&q=75${dpl} 1200w, /_next/image?url=%2Fwide.png&w=1920&q=75${dpl} 1920w, /_next/image?url=%2Fwide.png&w=2048&q=75${dpl} 2048w, /_next/image?url=%2Fwide.png&w=3840&q=75${dpl} 3840w`
    )
    expect(await attribute(browser, `#${id}`, 'sizes')).toBe('100vw')
    await browser.setViewport({
      width: width + delta,
      height: height + delta,
    })
    expect(await getComputed(browser, id, 'width')).toBeGreaterThan(width)
    expect(await getComputed(browser, id, 'height')).toBeGreaterThan(height)
    await browser.setViewport({
      width: width - delta,
      height: height - delta,
    })
    const newWidth = await getComputed(browser, id, 'width')
    const newHeight = await getComputed(browser, id, 'height')
    expect(newWidth).toBeLessThan(width)
    expect(newHeight).toBeLessThan(height)
    expect(getRatio(newWidth, newHeight)).toBeCloseTo(getRatio(width, height), 1)
  })

  test('should work with layout-fill to fill the parent but NOT stretch with viewport', async ({
    browser,
  }) => {
    await openPage(browser, next, '/layout-fill')
    const width = 600
    const height = 350
    const delta = 150
    const id = 'fill1'

    await element(browser, `#${id}`)
    await expect
      .poll(() => getSrc(browser, next, id), { timeout: 3_000 })
      .toBe(`/_next/image?url=%2Fwide.png&w=3840&q=75${dpl}`)
    expect(await attribute(browser, `#${id}`, 'srcset')).toBe(
      `/_next/image?url=%2Fwide.png&w=640&q=75${dpl} 640w, /_next/image?url=%2Fwide.png&w=750&q=75${dpl} 750w, /_next/image?url=%2Fwide.png&w=828&q=75${dpl} 828w, /_next/image?url=%2Fwide.png&w=1080&q=75${dpl} 1080w, /_next/image?url=%2Fwide.png&w=1200&q=75${dpl} 1200w, /_next/image?url=%2Fwide.png&w=1920&q=75${dpl} 1920w, /_next/image?url=%2Fwide.png&w=2048&q=75${dpl} 2048w, /_next/image?url=%2Fwide.png&w=3840&q=75${dpl} 3840w`
    )
    expect(await attribute(browser, `#${id}`, 'sizes')).toBe('100vw')
    await browser.setViewport({
      width: width + delta,
      height: height + delta,
    })
    expect(await getComputed(browser, id, 'width')).toBe(width)
    expect(await getComputed(browser, id, 'height')).toBe(height)
    await browser.setViewport({
      width: width - delta,
      height: height - delta,
    })
    const newWidth = await getComputed(browser, id, 'width')
    const newHeight = await getComputed(browser, id, 'height')
    expect(newWidth).toBe(width)
    expect(newHeight).toBe(height)
    expect(getRatio(newWidth, newHeight)).toBeCloseTo(getRatio(width, height), 1)
  })

  test('should work with layout-fill to fill the parent and stretch with viewport', async ({
    browser,
  }) => {
    await openPage(browser, next, '/layout-fill')
    const id = 'fill2'
    const width = await getComputed(browser, id, 'width')
    const height = await getComputed(browser, id, 'height')
    await browser.evaluate(`document.getElementById("${id}").scrollIntoView()`)

    await element(browser, `#${id}`)
    await expect
      .poll(() => getSrc(browser, next, id), { timeout: 3_000 })
      .toBe(`/_next/image?url=%2Fwide.png&w=3840&q=75${dpl}`)

    await expect
      .poll(() => browser.evaluate(`document.querySelector('#${id}').getAttribute('srcset')`), {
        timeout: 3_000,
      })
      .toBe(
        `/_next/image?url=%2Fwide.png&w=640&q=75${dpl} 640w, /_next/image?url=%2Fwide.png&w=750&q=75${dpl} 750w, /_next/image?url=%2Fwide.png&w=828&q=75${dpl} 828w, /_next/image?url=%2Fwide.png&w=1080&q=75${dpl} 1080w, /_next/image?url=%2Fwide.png&w=1200&q=75${dpl} 1200w, /_next/image?url=%2Fwide.png&w=1920&q=75${dpl} 1920w, /_next/image?url=%2Fwide.png&w=2048&q=75${dpl} 2048w, /_next/image?url=%2Fwide.png&w=3840&q=75${dpl} 3840w`
      )

    expect(await attribute(browser, `#${id}`, 'sizes')).toBe('100vw')
    expect(await getComputed(browser, id, 'width')).toBe(width)
    expect(await getComputed(browser, id, 'height')).toBe(height)
    const delta = 150
    const largeWidth = Number(width) + delta
    const largeHeight = Number(height) + delta
    await browser.setViewport({
      width: largeWidth,
      height: largeHeight,
    })
    expect(await getComputed(browser, id, 'width')).toBe(largeWidth)
    expect(await getComputed(browser, id, 'height')).toBe(largeHeight)
    const smallWidth = Number(width) - delta
    const smallHeight = Number(height) - delta
    await browser.setViewport({
      width: smallWidth,
      height: smallHeight,
    })
    expect(await getComputed(browser, id, 'width')).toBe(smallWidth)
    expect(await getComputed(browser, id, 'height')).toBe(smallHeight)

    const objectFit = await browser.evaluate(`document.getElementById("${id}").style.objectFit`)
    const objectPosition = await browser.evaluate(
      `document.getElementById("${id}").style.objectPosition`
    )
    expect(objectFit).toBe('cover')
    expect(objectPosition).toBe('left center')
    await browser.evaluate(`document.getElementById("fill3").scrollIntoView()`)
    await expect
      .poll(() => browser.evaluate(`document.querySelector('#fill3').getAttribute('srcset')`), {
        timeout: 3_000,
      })
      .toBe(
        `/_next/image?url=%2Fwide.png&w=256&q=75${dpl} 256w, /_next/image?url=%2Fwide.png&w=384&q=75${dpl} 384w, /_next/image?url=%2Fwide.png&w=640&q=75${dpl} 640w, /_next/image?url=%2Fwide.png&w=750&q=75${dpl} 750w, /_next/image?url=%2Fwide.png&w=828&q=75${dpl} 828w, /_next/image?url=%2Fwide.png&w=1080&q=75${dpl} 1080w, /_next/image?url=%2Fwide.png&w=1200&q=75${dpl} 1200w, /_next/image?url=%2Fwide.png&w=1920&q=75${dpl} 1920w, /_next/image?url=%2Fwide.png&w=2048&q=75${dpl} 2048w, /_next/image?url=%2Fwide.png&w=3840&q=75${dpl} 3840w`
      )

    await browser.evaluate(`document.getElementById("fill4").scrollIntoView()`)
    await expect
      .poll(() => browser.evaluate(`document.querySelector('#fill4').getAttribute('srcset')`), {
        timeout: 3_000,
      })
      .toBe(
        `/_next/image?url=%2Fwide.png&w=32&q=75${dpl} 32w, /_next/image?url=%2Fwide.png&w=48&q=75${dpl} 48w, /_next/image?url=%2Fwide.png&w=64&q=75${dpl} 64w, /_next/image?url=%2Fwide.png&w=96&q=75${dpl} 96w, /_next/image?url=%2Fwide.png&w=128&q=75${dpl} 128w, /_next/image?url=%2Fwide.png&w=256&q=75${dpl} 256w, /_next/image?url=%2Fwide.png&w=384&q=75${dpl} 384w, /_next/image?url=%2Fwide.png&w=640&q=75${dpl} 640w, /_next/image?url=%2Fwide.png&w=750&q=75${dpl} 750w, /_next/image?url=%2Fwide.png&w=828&q=75${dpl} 828w, /_next/image?url=%2Fwide.png&w=1080&q=75${dpl} 1080w, /_next/image?url=%2Fwide.png&w=1200&q=75${dpl} 1200w, /_next/image?url=%2Fwide.png&w=1920&q=75${dpl} 1920w, /_next/image?url=%2Fwide.png&w=2048&q=75${dpl} 2048w, /_next/image?url=%2Fwide.png&w=3840&q=75${dpl} 3840w`
      )
  })

  test('should work with sizes and automatically use layout-responsive', async ({ browser }) => {
    await openPage(browser, next, '/sizes')
    const width = 1200
    const height = 700
    const delta = 250
    const id = 'sizes1'

    await element(browser, `#${id}`)
    await expect
      .poll(() => getSrc(browser, next, id), { timeout: 3_000 })
      .toBe(`/_next/image?url=%2Fwide.png&w=3840&q=75${dpl}`)
    expect(await attribute(browser, `#${id}`, 'srcset')).toBe(
      `/_next/image?url=%2Fwide.png&w=32&q=75${dpl} 32w, /_next/image?url=%2Fwide.png&w=48&q=75${dpl} 48w, /_next/image?url=%2Fwide.png&w=64&q=75${dpl} 64w, /_next/image?url=%2Fwide.png&w=96&q=75${dpl} 96w, /_next/image?url=%2Fwide.png&w=128&q=75${dpl} 128w, /_next/image?url=%2Fwide.png&w=256&q=75${dpl} 256w, /_next/image?url=%2Fwide.png&w=384&q=75${dpl} 384w, /_next/image?url=%2Fwide.png&w=640&q=75${dpl} 640w, /_next/image?url=%2Fwide.png&w=750&q=75${dpl} 750w, /_next/image?url=%2Fwide.png&w=828&q=75${dpl} 828w, /_next/image?url=%2Fwide.png&w=1080&q=75${dpl} 1080w, /_next/image?url=%2Fwide.png&w=1200&q=75${dpl} 1200w, /_next/image?url=%2Fwide.png&w=1920&q=75${dpl} 1920w, /_next/image?url=%2Fwide.png&w=2048&q=75${dpl} 2048w, /_next/image?url=%2Fwide.png&w=3840&q=75${dpl} 3840w`
    )
    expect(await attribute(browser, `#${id}`, 'sizes')).toBe('(max-width: 2048px) 1200px, 3840px')
    await browser.setViewport({
      width: width + delta,
      height: height + delta,
    })
    expect(await getComputed(browser, id, 'width')).toBeGreaterThan(width)
    expect(await getComputed(browser, id, 'height')).toBeGreaterThan(height)
    await browser.setViewport({
      width: width - delta,
      height: height - delta,
    })
    const newWidth = await getComputed(browser, id, 'width')
    const newHeight = await getComputed(browser, id, 'height')
    expect(newWidth).toBeLessThan(width)
    expect(newHeight).toBeLessThan(height)
    expect(getRatio(newWidth, newHeight)).toBeCloseTo(getRatio(width, height), 1)
  })

  test('should handle the styles prop appropriately', async ({ browser }) => {
    await openPage(browser, next, '/style-prop', { recordLogs: true })

    expect(await attribute(browser, '#with-styles', 'style')).toBe(
      'border-radius:10px;padding:0;position:absolute;top:0;left:0;bottom:0;right:0;box-sizing:border-box;border:none;margin:auto;display:block;width:0;height:0;min-width:100%;max-width:100%;min-height:100%;max-height:100%'
    )
    expect(await attribute(browser, '#with-overlapping-styles-intrinsic', 'style')).toBe(
      'width:0;border-radius:10px;margin:auto;position:absolute;top:0;left:0;bottom:0;right:0;box-sizing:border-box;padding:0;border:none;display:block;height:0;min-width:100%;max-width:100%;min-height:100%;max-height:100%'
    )

    expect(await attribute(browser, '#without-styles-responsive', 'style')).toBe(
      'position:absolute;top:0;left:0;bottom:0;right:0;box-sizing:border-box;padding:0;border:none;margin:auto;display:block;width:0;height:0;min-width:100%;max-width:100%;min-height:100%;max-height:100%'
    )

    if (isNextDev) {
      await wait(1000)
      const warnings = (await logMessages(browser)).join('\n')
      expect(warnings).toMatch(
        /Image with src \/test.png is assigned the following styles, which are overwritten by automatically-generated styles: padding/gm
      )
      expect(warnings).toMatch(
        /Image with src \/test.jpg is assigned the following styles, which are overwritten by automatically-generated styles: width, margin/gm
      )
      expect(warnings).not.toMatch(/Image with src \/test.webp is assigned the following styles/gm)
    }
  })

  test('should correctly ignore prose styles', async ({ browser }) => {
    await openPage(browser, next, '/prose')

    const id = 'prose-image'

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

    await browser.evaluate(`document.querySelector("footer").scrollIntoView({behavior: "smooth"})`)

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

  if (!isNextDev) {
    test('should correctly rotate image', async ({ browser }) => {
      await openPage(browser, next, '/rotated')

      const id = 'exif-rotation-image'

      await expect
        .poll(
          () => browser.evaluate(`document.getElementById(${JSON.stringify(id)}).naturalWidth`),
          { timeout: 3_000 }
        )
        .toBeGreaterThan(0)

      await wait(1000)

      const computedWidth = await getComputed(browser, id, 'width')
      const computedHeight = await getComputed(browser, id, 'height')
      expect(getRatio(computedWidth, computedHeight)).toBeCloseTo(0.5625, 1)
    })
  }

  test('should have blurry placeholder when enabled', async () => {
    const html = await renderHTML(next, '/blurry-placeholder')
    const $html = cheerio.load(html)

    $html('noscript > img').attr('id', 'unused')

    expect($html('#blurry-placeholder')[0].attribs.style).toContain(
      `background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400' viewBox='0 0 400 400'%3E%3Cfilter id='blur' filterUnits='userSpaceOnUse' color-interpolation-filters='sRGB'%3E%3CfeGaussianBlur stdDeviation='20' edgeMode='duplicate' /%3E%3CfeComponentTransfer%3E%3CfeFuncA type='discrete' tableValues='1 1' /%3E%3C/feComponentTransfer%3E%3C/filter%3E%3Cimage filter='url(%23blur)' href='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMDAwMDAwQEBAQFBQUFBQcHBgYHBwsICQgJCAsRCwwLCwwLEQ8SDw4PEg8bFRMTFRsfGhkaHyYiIiYwLTA+PlT/wAALCAAKAAoBAREA/8QAMwABAQEAAAAAAAAAAAAAAAAAAAcJEAABAwUAAwAAAAAAAAAAAAAFAAYRAQMEEyEVMlH/2gAIAQEAAD8Az1bLPaxhiuk0QdeCOLDtHixN2dmd2bsc5FPX7VTREX//2Q==' x='0' y='0' height='100%25' width='100%25'/%3E%3C/svg%3E")`
    )

    expect($html('#blurry-placeholder')[0].attribs.style).toContain(`background-position:0% 0%`)

    expect($html('#blurry-placeholder-tall-centered')[0].attribs.style).toContain(
      `background-position:center`
    )

    expect($html('#blurry-placeholder-with-lazy')[0].attribs.style).toContain(
      `background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400' viewBox='0 0 400 400'%3E%3Cfilter id='blur' filterUnits='userSpaceOnUse' color-interpolation-filters='sRGB'%3E%3CfeGaussianBlur stdDeviation='20' edgeMode='duplicate' /%3E%3CfeComponentTransfer%3E%3CfeFuncA type='discrete' tableValues='1 1' /%3E%3C/feComponentTransfer%3E%3C/filter%3E%3Cimage filter='url(%23blur)' href='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMDAwMDAwQEBAQFBQUFBQcHBgYHBwsICQgJCAsRCwwLCwwLEQ8SDw4PEg8bFRMTFRsfGhkaHyYiIiYwLTA+PlT/wAALCAAKAAoBAREA/8QAMwABAQEAAAAAAAAAAAAAAAAAAAcJEAABAwUAAwAAAAAAAAAAAAAFAAYRAQMEEyEVMlH/2gAIAQEAAD8Az1bLPaxhiuk0QdeCOLDtHixN2dmd2bsc5FPX7VTREX//2Q==' x='0' y='0' height='100%25' width='100%25'/%3E%3C/svg%3E")`
    )
  })

  test('should not use blurry placeholder for <noscript> image', async () => {
    const html = await renderHTML(next, '/blurry-placeholder')
    const $html = cheerio.load(html)
    const style = $html('noscript > img')[0].attribs.style

    expect(style).not.toContain(`background-position`)
    expect(style).not.toContain(`background-size`)
    expect(style).not.toContain(
      `background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400' viewBox='0 0 400 400'%3E%3Cfilter id='blur' filterUnits='userSpaceOnUse' color-interpolation-filters='sRGB'%3E%3CfeGaussianBlur stdDeviation='20' edgeMode='duplicate' /%3E%3CfeComponentTransfer%3E%3CfeFuncA type='discrete' tableValues='1 1' /%3E%3C/feComponentTransfer%3E%3C/filter%3E%3Cimage filter='url(%23blur)' href='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMDAwMDAwQEBAQFBQUFBQcHBgYHBwsICQgJCAsRCwwLCwwLEQ8SDw4PEg8bFRMTFRsfGhkaHyYiIiYwLTA+PlT/wAALCAAKAAoBAREA/8QAMwABAQEAAAAAAAAAAAAAAAAAAAcJEAABAwUAAwAAAAAAAAAAAAAFAAYRAQMEEyEVMlH/2gAIAQEAAD8Az1bLPaxhiuk0QdeCOLDtHixN2dmd2bsc5FPX7VTREX//2Q==' x='0' y='0' height='100%25' width='100%25'/%3E%3C/svg%3E")`
    )
  })

  test('should remove blurry placeholder after image loads', async ({ browser }) => {
    await openPage(browser, next, '/blurry-placeholder')
    await expect
      .poll(() => getComputedStyle(browser, 'blurry-placeholder', 'background-image'), {
        timeout: 3_000,
      })
      .toBe('none')

    expect(
      await getComputedStyle(browser, 'blurry-placeholder-with-lazy', 'background-image')
    ).toBe(
      `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400' viewBox='0 0 400 400'%3E%3Cfilter id='blur' filterUnits='userSpaceOnUse' color-interpolation-filters='sRGB'%3E%3CfeGaussianBlur stdDeviation='20' edgeMode='duplicate' /%3E%3CfeComponentTransfer%3E%3CfeFuncA type='discrete' tableValues='1 1' /%3E%3C/feComponentTransfer%3E%3C/filter%3E%3Cimage filter='url(%23blur)' href='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMDAwMDAwQEBAQFBQUFBQcHBgYHBwsICQgJCAsRCwwLCwwLEQ8SDw4PEg8bFRMTFRsfGhkaHyYiIiYwLTA+PlT/wAALCAAKAAoBAREA/8QAMwABAQEAAAAAAAAAAAAAAAAAAAcJEAABAwUAAwAAAAAAAAAAAAAFAAYRAQMEEyEVMlH/2gAIAQEAAD8Az1bLPaxhiuk0QdeCOLDtHixN2dmd2bsc5FPX7VTREX//2Q==' x='0' y='0' height='100%25' width='100%25'/%3E%3C/svg%3E")`
    )

    await browser.evaluate('document.getElementById("spacer").remove()')

    await expect
      .poll(() => getComputedStyle(browser, 'blurry-placeholder-with-lazy', 'background-image'), {
        timeout: 3_000,
      })
      .toBe('none')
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
