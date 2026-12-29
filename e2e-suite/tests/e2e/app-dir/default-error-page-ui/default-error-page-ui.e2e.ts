// Ported from test/e2e/app-dir/default-error-page-ui/default-error-page-ui.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox } from '../../../../support/overlay.ts'
import { computedCss } from '../../../../support/page.ts'

test.describe('app dir - default error page UI', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/default-error-page-ui/default-error-page-ui.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render client error page with correct UI elements', async ({ browser }) => {
    await openPage(browser, next, '/trigger-error')

    // Trigger a client-side error
    await browser.locator('#trigger-error').click()

    // Skip UI checks in dev mode (redbox overlay covers the error page)
    if (isNextDev) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Test client error",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "app/trigger-error/page.js (9:11) @ TriggerErrorPage
       >  9 |     throw new Error('Test client error')
            |           ^",
         "stack": [
           "TriggerErrorPage app/trigger-error/page.js (9:11)",
         ],
       }
      `
      )
      return
    }

    // In production mode, verify the client error page UI elements

    // Check that the SVG icon is present (32x32 size)
    const svgIcon = browser.locator('svg').first()
    await svgIcon.waitFor({ timeout: 5_000 })
    await expect(svgIcon).toHaveAttribute('width', '32')
    await expect(svgIcon).toHaveAttribute('height', '32')

    // Check the error title
    await expect(browser.locator('h1').first()).toHaveText('This page couldn\u2019t load')

    // Check the error message - client errors show "Reload to try again, or go back."
    await expect(browser.locator('p').first()).toContainText('Reload to try again, or go back')

    // Check the "Reload" button exists
    const buttons = browser.locator('button')
    await expect(buttons.nth(0)).toHaveText('Reload')

    // Check "Back" button exists for client errors
    await expect(buttons.nth(1)).toHaveText('Back')
  })

  test('should reload the page when Reload page button is clicked', async ({ browser }) => {
    await openPage(browser, next, '/trigger-error')

    // Trigger a client-side error
    await browser.locator('#trigger-error').click()

    // Skip in dev mode (redbox overlay)
    if (isNextDev) {
      return
    }

    // Get the current URL
    const urlBefore = await browser.url()

    // Click the Reload page button
    await browser.locator('button').first().click()

    // Wait for page to reload (should be back to the trigger-error page)
    await browser.locator('#trigger-error').waitFor({ timeout: 10_000 })

    // Verify we're on the same page
    const urlAfter = await browser.url()
    expect(urlAfter).toBe(urlBefore)

    // Verify the page content is showing (not the error)
    await expect(browser.locator('h1').first()).toHaveText('Trigger Error Page')
  })

  test('should have proper styling in the default error page', async ({ browser }) => {
    await openPage(browser, next, '/trigger-error')

    // Trigger a client-side error
    await browser.locator('#trigger-error').click()

    // Skip in dev mode
    if (isNextDev) {
      return
    }

    // Check that the title has neutral dark color (not red)
    await browser.locator('h1').first().waitFor({ timeout: 5_000 })
    const titleColor = await computedCss(browser, 'h1', 'color')
    // In light mode: #171717 = rgb(23, 23, 23)
    expect(titleColor).toContain('23')

    // Check that the primary button has dark background
    await browser.locator('button').first().waitFor({ timeout: 5_000 })
    const buttonBg = await computedCss(browser, 'button', 'background-color')
    // Dark = rgb(23, 23, 23) (#171717)
    expect(buttonBg).toContain('23')
  })

  test('should display server error page with Error reference', async ({ browser }) => {
    await openPage(browser, next, '/server-error')

    // Skip in dev mode (redbox overlay)
    if (isNextDev) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Test server error",
         "environmentLabel": "Server",
         "label": "Runtime Error",
         "source": "app/server-error/page.js (6:9) @ ServerErrorContent
       > 6 |   throw new Error('Test server error')
           |         ^",
         "stack": [
           "ServerErrorContent app/server-error/page.js (6:9)",
         ],
       }
      `
      )
      return
    }

    // In production mode, verify the server error page
    const html = await browser.evaluate(() => document.documentElement.innerHTML)

    // Server errors show "This page couldn\u2019t load"
    expect(html).toContain('This page couldn\u2019t load')

    // Server errors show "A server error occurred"
    expect(html).toContain('A server error occurred')

    // Server errors show "ERROR" with digest
    expect(html).toMatch(/ERROR \w+/)
  })

  test('should have left-aligned text in error page', async ({ browser }) => {
    await openPage(browser, next, '/trigger-error')

    await browser.locator('#trigger-error').click()

    if (isNextDev) {
      return
    }

    // Check that the h1 has left text alignment
    await browser.locator('h1').first().waitFor({ timeout: 5_000 })
    expect(await computedCss(browser, 'h1', 'text-align')).toBe('left')
  })
})
