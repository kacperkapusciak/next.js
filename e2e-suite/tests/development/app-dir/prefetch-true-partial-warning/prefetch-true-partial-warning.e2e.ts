// Ported from test/development/app-dir/prefetch-true-partial-warning/prefetch-true-partial-warning.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { expectCollapsedRedbox } from '../../../../support/overlay.ts'

test.describe('prefetch-true-partial-warning', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/prefetch-true-partial-warning/prefetch-true-partial-warning.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // A stable substring of the dev warning emitted from navigation.ts.
  const WARNING = 'Next.js encountered dynamic data during prefetching'

  async function navigateViaAccordion(browser: Browser, href: string) {
    const toggle = browser.locator(`input[data-link-accordion="${href}"]`).first()
    await toggle.waitFor({ timeout: 5_000 })
    await toggle.click()
    const link = browser.locator(`a[href="${href}"]`).first()
    await link.waitFor({ timeout: 5_000 })
    await link.click()
  }

  test('warns when a prefetch={true} link navigates to a route without partial prefetching', async ({
    browser,
  }) => {
    await openPage(browser, next, '/', { recordLogs: true })
    await navigateViaAccordion(browser, '/default-route')

    // Wait for the navigation to fully complete (dynamic content rendered).
    // The warning fires synchronously at the start of the navigation, so by
    // now it must already be in the console log.
    await browser.locator('#dynamic-content').first().waitFor({ timeout: 10_000 })
    await expect(browser.locator('#dynamic-content').first()).toHaveText('Default dynamic')

    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Next.js encountered dynamic data during prefetching.",
       "environmentLabel": null,
       "label": "Instant",
       "source": "components/link-accordion.tsx (25:9) @ LinkAccordion
     > 25 |         <Link href={href} prefetch={prefetch}>
          |         ^",
       "stack": [
         "LinkAccordion components/link-accordion.tsx (25:9)",
         "Page app/page.tsx (10:11)",
       ],
     }
    `
    )
    expect(await browserLogs(browser)).toContain(
      expect.objectContaining({
        source: 'error',
        message: expect.stringContaining(WARNING),
      })
    )
  })

  test('does not warn when the target route opts into partial prefetching', async ({ browser }) => {
    await openPage(browser, next, '/', { recordLogs: true })
    await navigateViaAccordion(browser, '/partial-route')

    await browser.locator('#dynamic-content').first().waitFor({ timeout: 10_000 })
    await expect(browser.locator('#dynamic-content').first()).toHaveText('Partial dynamic')

    expect(await browserLogs(browser)).not.toContain(
      expect.objectContaining({
        source: 'error',
        message: expect.stringContaining(WARNING),
      })
    )
  })

  test('does not warn for a default (non-full) prefetch link', async ({ browser }) => {
    await openPage(browser, next, '/', { recordLogs: true })
    await navigateViaAccordion(browser, '/control-route')

    await browser.locator('#dynamic-content').first().waitFor({ timeout: 10_000 })
    await expect(browser.locator('#dynamic-content').first()).toHaveText('Control dynamic')

    expect(await browserLogs(browser)).not.toContain(
      expect.objectContaining({
        source: 'error',
        message: expect.stringContaining(WARNING),
      })
    )
  })

  test('does not warn when the target page exports instant = false', async ({ browser }) => {
    await openPage(browser, next, '/', { recordLogs: true })
    await navigateViaAccordion(browser, '/instant-false-route')

    await browser.locator('#dynamic-content').first().waitFor({ timeout: 10_000 })
    await expect(browser.locator('#dynamic-content').first()).toHaveText('Instant-false dynamic')

    expect(await browserLogs(browser)).not.toContain(
      expect.objectContaining({
        source: 'error',
        message: expect.stringContaining(WARNING),
      })
    )
  })

  test('does not warn when instant = false is set on a parent layout', async ({ browser }) => {
    await openPage(browser, next, '/', { recordLogs: true })
    await navigateViaAccordion(browser, '/instant-false-layout')

    await browser.locator('#dynamic-content').first().waitFor({ timeout: 10_000 })
    await expect(browser.locator('#dynamic-content').first()).toHaveText(
      'Layout-instant-false dynamic'
    )

    expect(await browserLogs(browser)).not.toContain(
      expect.objectContaining({
        source: 'error',
        message: expect.stringContaining(WARNING),
      })
    )
  })
})
