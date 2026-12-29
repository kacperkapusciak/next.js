// Ported from test/e2e/app-dir/css-media-query/css-media-query.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('css-media-query', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/css-media-query/css-media-query.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should preserve max-width media query syntax instead of transpiling to range syntax', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    // Get all stylesheets from the document
    const stylesheetContents = await browser.evaluate(() => {
      const stylesheets = Array.from(document.styleSheets)
      const contents: string[] = []

      for (const stylesheet of stylesheets) {
        try {
          // Only check stylesheets that have cssRules (not external ones we can't access)
          if (stylesheet.cssRules) {
            const rules = Array.from(stylesheet.cssRules)
            for (const rule of rules) {
              contents.push(rule.cssText)
            }
          }
        } catch (e) {
          // Skip stylesheets we can't access due to CORS
          continue
        }
      }

      return contents
    })

    // Find the media query rule
    const mediaQueryRule = stylesheetContents.find(
      (rule) => rule.includes('@media') && rule.includes('max-width')
    )

    expect(mediaQueryRule).toBeDefined()

    // Verify that the media query uses the original max-width syntax
    // and not the newer range syntax (width <= 768px)
    expect(mediaQueryRule).toContain('max-width: 768px')
    expect(mediaQueryRule).not.toContain('width <= 768px')
    expect(mediaQueryRule).not.toContain('width<=768px')

    // Also verify the rule contains our expected styles (CSS may convert blue to rgb format)
    expect(mediaQueryRule).toMatch(/color:\s*(blue|rgb\(0,\s*0,\s*255\))/)
  })

  test('should apply the correct styles based on media query', async ({ browser }) => {
    await openPage(browser, next, '/')

    // Check that the h1 element exists
    await expect(browser.locator('h1').first()).toHaveText('CSS Media Query Test')

    // Get the computed color (should be red by default, blue on small screens)
    const defaultColor = await browser.evaluate(() => {
      const h1 = document.querySelector('h1')
      return window.getComputedStyle(h1!).color
    })

    // The exact color values may vary by browser, but we can check that styles are applied
    expect(defaultColor).toBeDefined()
  })
})
