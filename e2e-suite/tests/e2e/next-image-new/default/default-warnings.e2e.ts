// Ported from test/e2e/next-image-new/default/default-warnings.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

// These image warnings are surfaced by the development server.
test.describe('Image Component Default Tests', { skip: forceGate('dev') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/default/default-warnings.test.ts',
    setup: { disableAutoSkewProtection: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should warn when using a very small image with placeholder=blur', async ({ browser }) => {
    await openPage(browser, next, '/small-img-import', { recordLogs: true })

    const warnings = (await browserLogs(browser)).map((log) => log.message).join('\n')
    await overlay(browser).waitForNoRedbox()
    expect(warnings).toMatch(
      /Image with src (.*)jpg(.*) is smaller than 40x40. Consider removing(.*)/gm
    )
  })

  test('should not warn when Image is child of p', async ({ browser }) => {
    await openPage(browser, next, '/inside-paragraph', { recordLogs: true })

    const warnings = (await browserLogs(browser)).map((log) => log.message).join('\n')
    await overlay(browser).waitForNoRedbox()
    expect(warnings).not.toMatch(/Expected server HTML to contain a matching/gm)
    expect(warnings).not.toMatch(/cannot appear as a descendant/gm)
  })

  test('should warn when preload prop is missing on LCP image', async ({ browser }) => {
    await openPage(browser, next, '/preload-missing-warning', { recordLogs: true })
    // Wait for image to load:
    await expect
      .poll(() => browser.evaluate(`document.getElementById('responsive').naturalWidth`), {
        timeout: 3_000,
      })
      .toBeGreaterThan(0)
    await new Promise((r) => setTimeout(r, 1000))
    const warnings = (await browserLogs(browser)).map((log) => log.message).join('\n')
    await overlay(browser).waitForNoRedbox()
    expect(warnings).toMatch(
      /Image with src (.*)test(.*) was detected as the Largest Contentful Paint/gm
    )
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
    await new Promise((r) => setTimeout(r, 1000))
    const warnings = (await browserLogs(browser))
      .map((log) => log.message)
      .filter((log) => log.startsWith('Image with src'))
    expect(warnings[0]).toMatch(
      'Image with src "/test.png" was detected as the Largest Contentful Paint (LCP).'
    )
    expect(warnings.length).toBe(1)
  })
})
