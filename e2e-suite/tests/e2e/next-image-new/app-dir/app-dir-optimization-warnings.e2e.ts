// Ported from test/e2e/next-image-new/app-dir/app-dir-optimization-warnings.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import { attribute, logMessages } from '../image.util.ts'

// These image warnings are surfaced by the development server.
test.describe('Image Component App Dir Tests', { skip: forceGate('dev') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/app-dir/app-dir-optimization-warnings.test.ts',
    setup: { disableAutoSkewProtection: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should warn when quality is 50', async ({ browser }) => {
    await openPage(browser, next, '/quality-50', { recordLogs: true })

    const warnings = (await logMessages(browser)).join('\n')
    await overlay(browser).waitForNoRedbox()
    expect(warnings).toMatch(
      /Image with src (.*)jpg(.*) is using quality "50" which is not configured in images.qualities \[75\]. Please update your config to \[50, 75\]./gm
    )
  })

  test('should warn when loader is missing width', async ({ browser }) => {
    await openPage(browser, next, '/invalid-loader', { recordLogs: true })
    await browser.evaluate(`document.querySelector("footer").scrollIntoView()`)
    const warnings = (await logMessages(browser)).join('\n')
    await overlay(browser).waitForNoRedbox()
    expect(warnings).toMatch(
      /Image with src (.*)png(.*) has a "loader" property that does not implement width/gm
    )
    expect(warnings).not.toMatch(
      /Image with src (.*)jpg(.*) has a "loader" property that does not implement width/gm
    )
    expect(warnings).not.toMatch(
      /Image with src (.*)webp(.*) has a "loader" property that does not implement width/gm
    )
    expect(warnings).not.toMatch(
      /Image with src (.*)gif(.*) has a "loader" property that does not implement width/gm
    )
    expect(warnings).not.toMatch(
      /Image with src (.*)tiff(.*) has a "loader" property that does not implement width/gm
    )
  })

  test('should not warn when data url image with fill and sizes props', async ({ browser }) => {
    await openPage(browser, next, '/data-url-with-fill-and-sizes', { recordLogs: true })
    const warnings = (await logMessages(browser)).join('\n')
    await overlay(browser).waitForNoRedbox()
    expect(warnings).not.toMatch(
      /Image with src (.*) has "fill" but is missing "sizes" prop. Please add it to improve page performance/gm
    )
  })

  test('should not warn when svg, even if with loader prop or without', async ({ browser }) => {
    await openPage(browser, next, '/loader-svg', { recordLogs: true })
    await browser.evaluate(`document.querySelector("footer").scrollIntoView()`)
    const warnings = (await logMessages(browser)).join('\n')
    await overlay(browser).waitForNoRedbox()
    expect(warnings).not.toMatch(
      /Image with src (.*) has a "loader" property that does not implement width/gm
    )
    expect(await attribute(browser, '#with-loader', 'src')).toBe('/test.svg?size=256')
    expect(await attribute(browser, '#with-loader', 'srcset')).toBe(
      '/test.svg?size=128 1x, /test.svg?size=256 2x'
    )
    expect(await attribute(browser, '#without-loader', 'src')).toBe('/test.svg')
    expect(await attribute(browser, '#without-loader', 'srcset')).toBeFalsy()
  })
})
