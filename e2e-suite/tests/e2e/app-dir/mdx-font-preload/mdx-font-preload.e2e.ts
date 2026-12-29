// Ported from test/e2e/app-dir/mdx-font-preload/mdx-font-preload.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('mdx-font-preload', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/mdx-font-preload/mdx-font-preload.test.ts',
    setup: {
      dependencies: {
        '@next/mdx': 'workspace:*',
        '@mdx-js/loader': '^2.2.1',
        '@mdx-js/react': '^2.2.1',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render MDX page', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('h1').first()).toHaveText('MDX Page')
    await expect(browser.locator('p').first()).toHaveText(
      'This is an MDX page with font preloading.'
    )
  })

  test('should apply font class from layout', async ({ browser }) => {
    await openPage(browser, next, '/')
    const fontFamily = await browser.evaluate(() => getComputedStyle(document.body).fontFamily)
    expect(fontFamily).toMatch(/myFont/)
  })

  test('should preload font from layout on MDX page', async ({ browser }) => {
    await openPage(browser, next, '/')

    // Check for font preload link in DOM
    const fontPreloadLinks = browser.locator('link[as="font"]')
    expect(await fontPreloadLinks.count()).toBeGreaterThan(0)

    // Verify the preload link attributes
    const link = fontPreloadLinks.first()
    const rel = await link.getAttribute('rel')
    const as = await link.getAttribute('as')
    const type = await link.getAttribute('type')
    // The source's `getAttribute` reads a missing attribute as an empty string.
    const crossorigin = (await link.getAttribute('crossorigin')) ?? ''

    expect(rel).toBe('preload')
    expect(as).toBe('font')
    expect(type).toBe('font/woff2')
    expect(crossorigin).toBe('')
  })
})
