// Ported from test/e2e/next-image-legacy/default/default-diagnostics.test.ts
import { setTimeout as wait } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import { logMessages } from '../../next-image-new/image.util.ts'

test.describe('Image Component Tests', () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-legacy/default/default-diagnostics.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('should show missing src error', async ({ browser }) => {
      await openPage(browser, next, '/missing-src', { recordLogs: true })

      await overlay(browser).waitForNoRedbox()

      await expect(async () => {
        const logs = (await logMessages(browser)).join('\n')
        expect(logs).toMatch(/Image is missing required "src" property/gm)
      }).toPass({ timeout: 3_000 })
    })

    test('should show invalid src error', async ({ browser }) => {
      await openPage(browser, next, '/invalid-src')

      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxHeader()).toContain(
        'Invalid src prop (https://google.com/test.png) on `next/image`, hostname "google.com" is not configured under images in your `next.config.js`'
      )
    })

    test('should show invalid src error when protocol-relative', async ({ browser }) => {
      await openPage(browser, next, '/invalid-src-proto-relative')

      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxHeader()).toContain(
        'Failed to parse src "//assets.example.com/img.jpg" on `next/image`, protocol-relative URL (//) must be changed to an absolute URL (http:// or https://)'
      )
    })

    test('should show error when string src and placeholder=blur and blurDataURL is missing', async ({
      browser,
    }) => {
      await openPage(browser, next, '/invalid-placeholder-blur')

      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxHeader()).toContain(
        `Image with src "/test.png" has "placeholder='blur'" property but is missing the "blurDataURL" property.`
      )
    })

    test('should show error when not numeric string width or height', async ({ browser }) => {
      await openPage(browser, next, '/invalid-width-or-height')

      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxHeader()).toContain(
        `Image with src "/test.jpg" has invalid "width" or "height" property. These should be numeric values.`
      )
    })

    test('should show error when static import and placeholder=blur and blurDataUrl is missing', async ({
      browser,
    }) => {
      await openPage(browser, next, '/invalid-placeholder-blur-static')

      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxHeader()).toMatch(
        /Image with src "(.*)bmp" has "placeholder='blur'" property but is missing the "blurDataURL" property/
      )
    })

    test('should warn when img with layout=responsive is inside flex container', async ({
      browser,
    }) => {
      await openPage(browser, next, '/layout-responsive-inside-flex', { recordLogs: true })
      await browser.evaluate(`document.getElementById("img").scrollIntoView()`)
      await expect(async () => {
        const logs = (await logMessages(browser)).join('\n')
        expect(logs).toMatch(
          /Image with src (.*)jpg(.*) may not render properly as a child of a flex container. Consider wrapping the image with a div to configure the width/gm
        )
      }).toPass({ timeout: 3_000 })
      await overlay(browser).waitForNoRedbox()
    })

    test('should warn when img with layout=fill is inside a container without position relative', async ({
      browser,
    }) => {
      await openPage(browser, next, '/layout-fill-inside-nonrelative', { recordLogs: true })
      await browser.evaluate(`document.querySelector("footer").scrollIntoView()`)
      await wait(1000)
      const warnings = (await logMessages(browser)).join('\n')
      expect(warnings).toMatch(
        /Image with src (.*)jpg(.*) may not render properly with a parent using position:"static". Consider changing the parent style to position:"relative"/gm
      )
      expect(warnings).not.toMatch(/Image with src (.*)png(.*) may not render properly/gm)
      expect(warnings).not.toMatch(/Image with src (.*)avif(.*) may not render properly/gm)
      expect(warnings).not.toMatch(/Image with src (.*)webp(.*) may not render properly/gm)
      await overlay(browser).waitForNoRedbox()
    })

    test('should warn when using a very small image with placeholder=blur', async ({ browser }) => {
      await openPage(browser, next, '/small-img-import', { recordLogs: true })

      const warnings = (await logMessages(browser)).join('\n')
      await overlay(browser).waitForNoRedbox()
      expect(warnings).toMatch(
        /Image with src (.*)jpg(.*) is smaller than 40x40. Consider removing(.*)/gm
      )
    })

    test('should warn when quality is 50', async ({ browser }) => {
      await openPage(browser, next, '/quality-50', { recordLogs: true })

      const warnings = (await logMessages(browser)).join('\n')
      await overlay(browser).waitForNoRedbox()
      expect(warnings).toMatch(
        /Image with src (.*)jpg(.*) is using quality "50" which is not configured in images.qualities \[75\]. Please update your config to \[50, 75\]./gm
      )
    })
  } else {
    test('should not create an image folder in server/chunks', async () => {
      expect(await next.call('hasFile', '.next/server/chunks/static/media')).toBeFalsy()
    })
  }
})
