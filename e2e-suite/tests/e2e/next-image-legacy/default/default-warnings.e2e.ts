// Ported from test/e2e/next-image-legacy/default/default-warnings.test.ts
import { setTimeout as wait } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import { attribute, logMessages } from '../../next-image-new/image.util.ts'

// These warnings are only emitted by the development server.
test.describe('Image Component Tests', { skip: forceGate('dev') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-legacy/default/default-warnings.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not warn when Image is child of p', async ({ browser }) => {
    await openPage(browser, next, '/inside-paragraph', { recordLogs: true })

    const warnings = (await logMessages(browser)).join('\n')
    await overlay(browser).waitForNoRedbox()
    expect(warnings).not.toMatch(/Expected server HTML to contain a matching/gm)
    expect(warnings).not.toMatch(/cannot appear as a descendant/gm)
  })

  test('should warn when priority prop is missing on LCP image', async ({ browser }) => {
    await openPage(browser, next, '/priority-missing-warning', { recordLogs: true })
    await expect
      .poll(() => browser.evaluate(`document.getElementById('responsive').naturalWidth`), {
        timeout: 3_000,
      })
      .toBeGreaterThan(0)
    await wait(1000)
    const warnings = (await logMessages(browser)).join('\n')
    await overlay(browser).waitForNoRedbox()
    expect(warnings).toMatch(
      /Image with src (.*)test(.*) was detected as the Largest Contentful Paint/gm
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

  test('should warn when using sizes with incorrect layout', async ({ browser }) => {
    await openPage(browser, next, '/invalid-sizes', { recordLogs: true })
    await browser.evaluate(`document.querySelector("footer").scrollIntoView()`)
    const warnings = (await logMessages(browser)).join('\n')
    await overlay(browser).waitForNoRedbox()
    expect(warnings).toMatch(
      /Image with src (.*)png(.*) has "sizes" property but it will be ignored/gm
    )
    expect(warnings).toMatch(
      /Image with src (.*)jpg(.*) has "sizes" property but it will be ignored/gm
    )
    expect(warnings).not.toMatch(
      /Image with src (.*)webp(.*) has "sizes" property but it will be ignored/gm
    )
    expect(warnings).not.toMatch(
      /Image with src (.*)gif(.*) has "sizes" property but it will be ignored/gm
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
    expect(await attribute(browser, '#without-loader', 'srcset')).toBe('/test.svg 1x, /test.svg 2x')
  })

  test('should warn at most once even after state change', async ({ browser }) => {
    await openPage(browser, next, '/warning-once', { recordLogs: true })
    await browser.evaluate(`document.querySelector("footer").scrollIntoView()`)
    await browser.evaluate(`document.querySelector("button").click()`)
    await browser.evaluate(`document.querySelector("button").click()`)
    const count = await browser.evaluate(`document.querySelector("button").textContent`)
    expect(count).toBe('Count: 2')
    await expect
      .poll(() => browser.evaluate('document.getElementById("w").naturalWidth'), { timeout: 3_000 })
      .toBeGreaterThan(0)
    await wait(1000)
    const warnings = (await logMessages(browser)).filter((log) => log.startsWith('Image with src'))

    expect(warnings[0]).toMatch(
      'Image with src "/test.png" is using next/legacy/image which is deprecated and will be removed in a future version of Next.js.'
    )
    expect(warnings[1]).toMatch(
      'Image with src "/test.png" has "sizes" property but it will be ignored.'
    )
    expect(warnings[2]).toMatch(
      'Image with src "/test.png" was detected as the Largest Contentful Paint (LCP).'
    )
    expect(warnings.length).toBe(3)
  })
})
