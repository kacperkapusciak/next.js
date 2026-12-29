// Ported from test/e2e/next-image-legacy/default/default.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  attribute,
  attributesOfAll,
  getImageUrls,
  logMessages,
  renderHTML,
} from '../../next-image-new/image.util.ts'

test.describe('Image Component Tests', () => {
  const next = createNextApp({ source: 'test/e2e/next-image-legacy/default/default.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let dpl: string
  test.beforeAll(async () => {
    dpl = await next.call<string>('getDeploymentIdQuery', true)
  })

  test('should load the images', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect
      .poll(() => browser.evaluate(`document.getElementById('basic-image').naturalWidth`), {
        timeout: 3_000,
      })
      .toBeGreaterThan(0)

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
      .toBeGreaterThan(0)

    const entries = await attributesOfAll(browser, 'link[rel=preload][as=image]', [
      'imagesrcset',
      'imagesizes',
    ])

    expect(entries).toEqual([
      {
        imagesizes: '',
        imagesrcset: `/_next/image?url=%2Ftest.jpg&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.jpg&w=828&q=75${dpl} 2x`,
      },
      {
        imagesizes: '',
        imagesrcset: `/_next/image?url=%2Ftest.gif&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.gif&w=828&q=75${dpl} 2x`,
      },
      {
        imagesizes: '',
        imagesrcset: `/_next/image?url=%2Ftest.png&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.png&w=828&q=75${dpl} 2x`,
      },
      {
        imagesizes: '100vw',
        imagesrcset: `/_next/image?url=%2Fwide.png&w=640&q=75${dpl} 640w, /_next/image?url=%2Fwide.png&w=750&q=75${dpl} 750w, /_next/image?url=%2Fwide.png&w=828&q=75${dpl} 828w, /_next/image?url=%2Fwide.png&w=1080&q=75${dpl} 1080w, /_next/image?url=%2Fwide.png&w=1200&q=75${dpl} 1200w, /_next/image?url=%2Fwide.png&w=1920&q=75${dpl} 1920w, /_next/image?url=%2Fwide.png&w=2048&q=75${dpl} 2048w, /_next/image?url=%2Fwide.png&w=3840&q=75${dpl} 3840w`,
      },
      {
        imagesizes: '',
        imagesrcset: `/_next/image?url=%2Ftest.tiff&w=640&q=75${dpl} 1x, /_next/image?url=%2Ftest.tiff&w=828&q=75${dpl} 2x`,
      },
    ])

    expect(await attribute(browser, '#basic-image', 'loading')).toBe(null)
    expect(await attribute(browser, '#basic-image-with-crossorigin', 'loading')).toBe(null)
    expect(await attribute(browser, '#basic-image-with-referrerpolicy', 'loading')).toBe(null)
    expect(await attribute(browser, '#load-eager', 'loading')).toBe(null)
    expect(await attribute(browser, '#responsive1', 'loading')).toBe(null)
    expect(await attribute(browser, '#responsive2', 'loading')).toBe(null)
    expect(await attribute(browser, '#belowthefold', 'loading')).toBe(null)

    const warnings = (await logMessages(browser)).join('\n')
    expect(warnings).not.toMatch(/was detected as the Largest Contentful Paint/gm)

    expect(
      await browser
        .locator(
          'link[rel=preload][as=image][crossorigin=use-credentials][imagesrcset*="test.gif"]'
        )
        .count()
    ).toBe(1)

    expect(
      await browser
        .locator(
          'link[rel=preload][as=image][referrerpolicy="no-referrer"][imagesrcset*="test.png"]'
        )
        .count()
    ).toBe(1)
  })

  test('should not pass through user-provided srcset (causing a flash)', async () => {
    const html = await renderHTML(next, '/drop-srcset')
    const $html = cheerio.load(html)

    const els = $html('img').toArray()
    expect(els.length).toBe(2)

    const [el, noscriptEl] = els
    expect(noscriptEl.attribs.src).toBeDefined()
    expect(noscriptEl.attribs.srcset).toBeDefined()

    expect(el.attribs.src).toBeDefined()
    expect(el.attribs.srcset).toBeUndefined()
    expect(el.attribs.srcSet).toBeUndefined()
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
    await openPage(browser, next, '/on-loading-complete')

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
    // 400 / 1.5: the source expects 266, as Chromium 149 rounds it. e2e's Chromium 159 gives 267.
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg3").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded 1 img3 with dimensions 267x267')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg4").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded 1 img4 with dimensions 21x21')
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
      .toBe('intrinsic')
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
      .toBe('fixed')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img8").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test-rect.jpg/)
  })

  test('should callback native onLoad in most cases', async ({ browser }) => {
    await openPage(browser, next, '/on-load')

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
      .toBe('loaded 1 img1 with native onLoad')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg2").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded 1 img2 with native onLoad')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg3").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded 1 img3 with native onLoad')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg4").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded 1 img4 with native onLoad')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg8").textContent`), {
        timeout: 3_000,
      })
      .toBe('loaded 1 img8 with native onLoad')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img8").getAttribute("data-nimg")`), {
        timeout: 3_000,
      })
      .toBe('intrinsic')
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
      .toBe('loaded 3 img8 with native onLoad')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img8").getAttribute("data-nimg")`), {
        timeout: 3_000,
      })
      .toBe('fixed')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img8").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test-rect.jpg/)
  })

  test('should callback native onError when error occurred while loading image', async ({
    browser,
  }) => {
    await openPage(browser, next, '/on-error')

    await expect
      .poll(() => browser.evaluate(`document.getElementById("img1").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test\.png/)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("img2").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/nonexistent-img\.png/)
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg1").textContent`), {
        timeout: 3_000,
      })
      .toBe('no error occurred')
    await expect
      .poll(() => browser.evaluate(`document.getElementById("msg2").textContent`), {
        timeout: 3_000,
      })
      .toBe('error occurred while loading img2')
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

  test('should re-lazyload images after src changes', async ({ browser }) => {
    await openPage(browser, next, '/lazy-src-change')
    await expect
      .poll(() => browser.evaluate(`document.getElementById('basic-image').naturalWidth`), {
        timeout: 3_000,
      })
      .toBeLessThan(400)

    await browser.evaluate('document.getElementById("spacer").style.display = "none"')

    await expect
      .poll(() => browser.evaluate(`document.getElementById('basic-image').naturalWidth`), {
        timeout: 3_000,
      })
      .toBeGreaterThanOrEqual(400)

    await expect
      .poll(() => browser.evaluate(`document.getElementById("basic-image").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test\.jpg/)

    await browser.evaluate('document.getElementById("spacer").style.display = "block"')
    await browser.evaluate('document.getElementById("button-change-image-src").click()')
    await expect
      .poll(() => browser.evaluate(`document.getElementById('basic-image').naturalWidth`), {
        timeout: 3_000,
      })
      .toBeLessThan(400)

    await browser.evaluate('document.getElementById("spacer").style.display = "none"')
    await expect
      .poll(() => browser.evaluate(`document.getElementById('basic-image').naturalWidth`), {
        timeout: 3_000,
      })
      .toBeGreaterThanOrEqual(400)

    await expect
      .poll(() => browser.evaluate(`document.getElementById("basic-image").currentSrc`), {
        timeout: 3_000,
      })
      .toMatch(/test\.png/)
  })

  test('should initially load only two of four images using lazyroot', async ({ browser }) => {
    await openPage(browser, next, '/lazy-withref')
    await expect
      .poll(() => browser.evaluate(`document.getElementById('myImage1').naturalWidth`), {
        timeout: 3_000,
      })
      .toBeLessThan(400)

    await expect
      .poll(() => browser.evaluate(`document.getElementById('myImage4').naturalWidth`), {
        timeout: 3_000,
      })
      .toBeLessThan(400)

    await expect
      .poll(() => browser.evaluate(`document.getElementById('myImage2').naturalWidth`), {
        timeout: 3_000,
      })
      .toBeGreaterThanOrEqual(400)

    await expect
      .poll(() => browser.evaluate(`document.getElementById('myImage3').naturalWidth`), {
        timeout: 3_000,
      })
      .toBeGreaterThanOrEqual(400)

    const imageUrls = await getImageUrls(browser, next)
    expect(imageUrls).not.toContain(`${next.url}/_next/image?url=%2Ftest.jpg&w=828&q=75${dpl}`)
    expect(imageUrls).toContain(`${next.url}/_next/image?url=%2Ftest.png&w=828&q=75${dpl}`)
    expect(imageUrls).toContain(`${next.url}/test.svg`)
    expect(imageUrls).not.toContain(`${next.url}/_next/image?url=%2Ftest.webp&w=828&q=75${dpl}`)
  })
})
