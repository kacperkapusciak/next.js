// Ported from test/e2e/next-image-legacy/base-path/base-path.test.ts
import { setTimeout as wait } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlay } from '../../../../support/overlay.ts'

const { getDeploymentId } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

/** `elementByCss().getAttribute()`: waits for the first match, then reads it once. */
async function attribute(browser: Browser, selector: string, name: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000, state: 'visible' })
  return element.getAttribute(name)
}

// Deploy mode exclusion: This suite reads local build artifacts that deployments do not expose.
// Image URL assertions construct expected URLs via
// `getDeploymentId(next.testDir, ...)`, which reads the local
// `.next/required-server-files.json`. In deploy mode that file lives on
// Vercel's infrastructure (not on disk locally), so the constructed
// expected URL omits the `&dpl=...` query that Vercel injects at
// runtime. The assertions are about local-build URL shape, not deploy
// CDN URLs, so skip in deploy.
test.describe('Legacy Image Component basePath Tests', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-legacy/base-path/base-path.test.ts',
    setup: {
      disableAutoSkewProtection: true,
    },
  })
  let dpl: string
  test.beforeAll(async () => {
    await next.start()
    dpl = getDeploymentId(next.testDir, isNextDev).getDeploymentIdQuery(true)
  })
  test.afterAll(() => next.stop())

  async function getImageUrls(browser: Browser) {
    const sources = await browser.evaluate(() =>
      [...document.querySelectorAll('img')].map((image) => image.getAttribute('src') || '')
    )
    return sources.map((src) => new URL(src, next.url).toString())
  }

  async function getComputed(browser: Browser, id: string, prop: string) {
    const val = await browser.evaluate(`document.getElementById('${id}').${prop}`)
    if (typeof val === 'number') {
      return val
    }
    if (typeof val === 'string') {
      const v = parseInt(val, 10)
      if (isNaN(v)) {
        return val
      }
      return v
    }
    return null
  }

  async function getSrc(browser: Browser, id: string) {
    const src = await attribute(browser, `#${id}`, 'src')
    if (src) {
      const url = new URL(src, next.url)
      return url.href.slice(url.origin.length)
    }
  }

  function getRatio(width: unknown, height: unknown) {
    return Number(height) / Number(width)
  }

  test('should load the images', async ({ browser }) => {
    await openPage(browser, next, '/docs')

    await expect(async () => {
      const result = await browser.evaluate(`document.getElementById('basic-image').naturalWidth`)
      expect(result).not.toBe(0)
    }).toPass({ timeout: 3_000 })

    // The lazy image's placeholder already has a width, so its URL can come later.
    await expect
      .poll(() => getImageUrls(browser), { timeout: 3_000 })
      .toContain(`${next.url}/docs/_next/image?url=%2Fdocs%2Ftest.jpg&w=828&q=75${dpl}`)
  })

  test('should update the image on src change', async ({ browser }) => {
    await openPage(browser, next, '/docs/update')

    await expect(async () => {
      const src = await browser.evaluate(`document.getElementById("update-image").src`)
      expect(src).toMatch(/test\.jpg/)
    }).toPass({ timeout: 3_000 })

    await browser.evaluate(`document.getElementById("toggle").click()`)

    await expect(async () => {
      const src = await browser.evaluate(`document.getElementById("update-image").src`)
      expect(src).toMatch(/test\.png/)
    }).toPass({ timeout: 3_000 })
  })

  test('should work when using flexbox', async ({ browser }) => {
    await openPage(browser, next, '/docs/flex')
    await expect(async () => {
      const result = await browser.evaluate(`document.getElementById('basic-image').width`)
      expect(result).not.toBe(0)
    }).toPass({ timeout: 3_000 })
  })

  test('should work with layout-fixed so resizing window does not resize image', async ({
    browser,
  }) => {
    await openPage(browser, next, '/docs/layout-fixed')
    const width = 1200
    const height = 700
    const delta = 250
    const id = 'fixed1'

    await expect(async () => {
      expect(await getSrc(browser, id)).toBe(
        `/docs/_next/image?url=%2Fdocs%2Fwide.png&w=3840&q=75${dpl}`
      )
    }).toPass({ timeout: 3_000 })
    expect(await attribute(browser, `#${id}`, 'srcset')).toBe(
      `/docs/_next/image?url=%2Fdocs%2Fwide.png&w=1200&q=75${dpl} 1x, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=3840&q=75${dpl} 2x`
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
    await openPage(browser, next, '/docs/layout-intrinsic')
    const width = 1200
    const height = 700
    const delta = 250
    const id = 'intrinsic1'

    await expect(async () => {
      expect(await getSrc(browser, id)).toBe(
        `/docs/_next/image?url=%2Fdocs%2Fwide.png&w=3840&q=75${dpl}`
      )
    }).toPass({ timeout: 3_000 })
    expect(await attribute(browser, `#${id}`, 'srcset')).toBe(
      `/docs/_next/image?url=%2Fdocs%2Fwide.png&w=1200&q=75${dpl} 1x, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=3840&q=75${dpl} 2x`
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
    expect(Number(newWidth)).toBeLessThan(width)
    expect(Number(newHeight)).toBeLessThan(height)
    expect(getRatio(newWidth, newHeight)).toBeCloseTo(getRatio(width, height), 1)
  })

  test('should work with layout-responsive so resizing window maintains image aspect ratio', async ({
    browser,
  }) => {
    await openPage(browser, next, '/docs/layout-responsive')
    const width = 1200
    const height = 700
    const delta = 250
    const id = 'responsive1'

    await expect(async () => {
      expect(await getSrc(browser, id)).toBe(
        `/docs/_next/image?url=%2Fdocs%2Fwide.png&w=3840&q=75${dpl}`
      )
    }).toPass({ timeout: 3_000 })
    expect(await attribute(browser, `#${id}`, 'srcset')).toBe(
      `/docs/_next/image?url=%2Fdocs%2Fwide.png&w=640&q=75${dpl} 640w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=750&q=75${dpl} 750w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=828&q=75${dpl} 828w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=1080&q=75${dpl} 1080w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=1200&q=75${dpl} 1200w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=1920&q=75${dpl} 1920w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=2048&q=75${dpl} 2048w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=3840&q=75${dpl} 3840w`
    )
    expect(await attribute(browser, `#${id}`, 'sizes')).toBe('100vw')
    await browser.setViewport({
      width: width + delta,
      height: height + delta,
    })
    expect(Number(await getComputed(browser, id, 'width'))).toBeGreaterThan(width)
    expect(Number(await getComputed(browser, id, 'height'))).toBeGreaterThan(height)
    await browser.setViewport({
      width: width - delta,
      height: height - delta,
    })
    const newWidth = await getComputed(browser, id, 'width')
    const newHeight = await getComputed(browser, id, 'height')
    expect(Number(newWidth)).toBeLessThan(width)
    expect(Number(newHeight)).toBeLessThan(height)
    expect(getRatio(newWidth, newHeight)).toBeCloseTo(getRatio(width, height), 1)
  })

  test('should work with layout-fill to fill the parent but NOT stretch with viewport', async ({
    browser,
  }) => {
    await openPage(browser, next, '/docs/layout-fill')
    const width = 600
    const height = 350
    const delta = 150
    const id = 'fill1'

    await expect(async () => {
      expect(await getSrc(browser, id)).toBe(
        `/docs/_next/image?url=%2Fdocs%2Fwide.png&w=3840&q=75${dpl}`
      )
    }).toPass({ timeout: 3_000 })
    expect(await attribute(browser, `#${id}`, 'srcset')).toBe(
      `/docs/_next/image?url=%2Fdocs%2Fwide.png&w=640&q=75${dpl} 640w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=750&q=75${dpl} 750w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=828&q=75${dpl} 828w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=1080&q=75${dpl} 1080w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=1200&q=75${dpl} 1200w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=1920&q=75${dpl} 1920w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=2048&q=75${dpl} 2048w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=3840&q=75${dpl} 3840w`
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
    await openPage(browser, next, '/docs/layout-fill')
    const id = 'fill2'
    const width = await getComputed(browser, id, 'width')
    const height = await getComputed(browser, id, 'height')
    await browser.evaluate(`document.getElementById("${id}").scrollIntoView()`)

    await expect(async () => {
      expect(await getSrc(browser, id)).toBe(
        `/docs/_next/image?url=%2Fdocs%2Fwide.png&w=3840&q=75${dpl}`
      )
    }).toPass({ timeout: 3_000 })
    expect(await attribute(browser, `#${id}`, 'srcset')).toBe(
      `/docs/_next/image?url=%2Fdocs%2Fwide.png&w=640&q=75${dpl} 640w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=750&q=75${dpl} 750w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=828&q=75${dpl} 828w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=1080&q=75${dpl} 1080w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=1200&q=75${dpl} 1200w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=1920&q=75${dpl} 1920w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=2048&q=75${dpl} 2048w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=3840&q=75${dpl} 3840w`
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
  })

  test('should work with sizes and automatically use layout-responsive', async ({ browser }) => {
    await openPage(browser, next, '/docs/sizes')
    const width = 1200
    const height = 700
    const delta = 250
    const id = 'sizes1'

    await expect(async () => {
      expect(await getSrc(browser, id)).toBe(
        `/docs/_next/image?url=%2Fdocs%2Fwide.png&w=3840&q=75${dpl}`
      )
    }).toPass({ timeout: 3_000 })
    expect(await attribute(browser, `#${id}`, 'srcset')).toBe(
      `/docs/_next/image?url=%2Fdocs%2Fwide.png&w=32&q=75${dpl} 32w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=48&q=75${dpl} 48w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=64&q=75${dpl} 64w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=96&q=75${dpl} 96w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=128&q=75${dpl} 128w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=256&q=75${dpl} 256w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=384&q=75${dpl} 384w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=640&q=75${dpl} 640w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=750&q=75${dpl} 750w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=828&q=75${dpl} 828w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=1080&q=75${dpl} 1080w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=1200&q=75${dpl} 1200w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=1920&q=75${dpl} 1920w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=2048&q=75${dpl} 2048w, /docs/_next/image?url=%2Fdocs%2Fwide.png&w=3840&q=75${dpl} 3840w`
    )
    expect(await attribute(browser, `#${id}`, 'sizes')).toBe('(max-width: 2048px) 1200px, 3840px')
    await browser.setViewport({
      width: width + delta,
      height: height + delta,
    })
    expect(Number(await getComputed(browser, id, 'width'))).toBeGreaterThan(width)
    expect(Number(await getComputed(browser, id, 'height'))).toBeGreaterThan(height)
    await browser.setViewport({
      width: width - delta,
      height: height - delta,
    })
    const newWidth = await getComputed(browser, id, 'width')
    const newHeight = await getComputed(browser, id, 'height')
    expect(Number(newWidth)).toBeLessThan(width)
    expect(Number(newHeight)).toBeLessThan(height)
    expect(getRatio(newWidth, newHeight)).toBeCloseTo(getRatio(width, height), 1)
  })

  // Image validation errors are development diagnostics.
  test('should show missing src error', { skip: forceGate('dev') }, async ({ browser }) => {
    await openPage(browser, next, '/docs/missing-src', { recordLogs: true })

    await overlay(browser).waitForNoRedbox()

    await expect(async () => {
      const logs = (await browserLogs(browser)).map((log) => log.message).join('\n')
      expect(logs).toMatch(/Image is missing required "src" property/gm)
    }).toPass({ timeout: 3_000 })
  })

  test('should show invalid src error', { skip: forceGate('dev') }, async ({ browser }) => {
    await openPage(browser, next, '/docs/invalid-src')

    await overlay(browser).waitForRedbox()
    expect(await overlay(browser).getRedboxHeader()).toContain(
      'Invalid src prop (https://google.com/test.png) on `next/image`, hostname "google.com" is not configured under images in your `next.config.js`'
    )
  })

  test(
    'should show invalid src error when protocol-relative',
    { skip: forceGate('dev') },
    async ({ browser }) => {
      await openPage(browser, next, '/docs/invalid-src-proto-relative')

      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxHeader()).toContain(
        'Failed to parse src "//assets.example.com/img.jpg" on `next/image`, protocol-relative URL (//) must be changed to an absolute URL (http:// or https://)'
      )
    }
  )

  test('should correctly ignore prose styles', async ({ browser }) => {
    await openPage(browser, next, '/docs/prose')

    const id = 'prose-image'

    await expect(async () => {
      const result = await browser.evaluate(
        `document.getElementById(${JSON.stringify(id)}).naturalWidth`
      )
      expect(Number(result)).toBeGreaterThan(0)
    }).toPass({ timeout: 3_000 })

    await wait(1000)

    const computedWidth = await getComputed(browser, id, 'width')
    const computedHeight = await getComputed(browser, id, 'height')
    expect(getRatio(computedWidth, computedHeight)).toBeCloseTo(1, 1)
  })

  test('should correctly rotate image', { skip: forceGate('prod') }, async ({ browser }) => {
    await openPage(browser, next, '/docs/rotated')

    const id = 'exif-rotation-image'

    await expect(async () => {
      const result = await browser.evaluate(
        `document.getElementById(${JSON.stringify(id)}).naturalWidth`
      )
      expect(Number(result)).toBeGreaterThan(0)
    }).toPass({ timeout: 3_000 })

    await wait(1000)

    const computedWidth = await getComputed(browser, id, 'width')
    const computedHeight = await getComputed(browser, id, 'height')
    expect(getRatio(computedWidth, computedHeight)).toBeCloseTo(0.5625, 1)
  })
})
