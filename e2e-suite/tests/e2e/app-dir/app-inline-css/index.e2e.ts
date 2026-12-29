// Ported from test/e2e/app-dir/app-inline-css/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { NEXT_RSC_UNION_QUERY } from 'next/dist/client/components/app-router-headers.js'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const computedCss = (browser: Browser, selector: string, property: string) =>
  browser.evaluate(
    ({ selector, property }: { selector: string; property: string }) =>
      getComputedStyle(document.querySelector(selector)!).getPropertyValue(property),
    { selector, property }
  )

test.describe('app dir - css - experimental inline css', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/app-inline-css/index.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('Production only', { skip: isNextDev && 'production only' }, () => {
    test('should render page with correct styles', async ({ browser }) => {
      await openPage(browser, next, '/')

      await expect(browser.locator('style').first()).toContainText('color')

      await browser.locator('p').first().waitFor({ timeout: 5_000 })
      expect(await computedCss(browser, 'p', 'color')).toBe('rgb(255, 255, 0)') // yellow
    })

    test('should not return rsc payload with inlined style as a dynamic client nav', async () => {
      const rscPayload = await (
        await fetch(`${next.url}/a?${NEXT_RSC_UNION_QUERY}`, {
          method: 'GET',
          headers: {
            rsc: '1',
          },
        })
      ).text()

      const style = 'font-size'

      expect(rscPayload).toContain('__PAGE__') // sanity check
      expect(rscPayload).not.toContain(style)

      expect(
        await (
          await fetch(`${next.url}/a?${NEXT_RSC_UNION_QUERY}`, {
            method: 'GET',
          })
        ).text()
      ).toContain(style) // sanity check that HTML has the style
    })

    test('should have only one style tag when navigating from page with inlining to page without inlining', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')

      await browser.locator('#link-b').click()
      await browser.locator('#page-b').waitFor({ timeout: 10_000 })

      expect(await browser.locator('style').count()).toBe(1)
      expect(await browser.locator('link[rel="stylesheet"]').count()).toBe(0)
    })

    test('should apply font styles correctly via className', async ({ browser }) => {
      await openPage(browser, next, '/')

      await browser.locator('#with-font').waitFor({ timeout: 5_000 })
      const computedFontFamily = await computedCss(browser, '#with-font', 'font-family')

      expect(computedFontFamily).toBeTruthy()
      expect(computedFontFamily).not.toBe('Times')
    })

    test('should apply font styles correctly via CSS variable', async ({ browser }) => {
      await openPage(browser, next, '/')

      await browser.locator('body').waitFor({ timeout: 5_000 })
      const computedFontFamily = await computedCss(browser, 'body', 'font-family')

      expect(computedFontFamily).toBeTruthy()
      expect(computedFontFamily).not.toBe('Times')
    })

    test('should inline font-face with absolute src URL', async () => {
      const $ = cheerio.load(await (await fetch(next.url + '/')).text())

      const styleTag = $('style')
      expect(styleTag.length).toBeGreaterThan(0)

      const styleContent = styleTag.html()!
      expect(styleContent).toMatch(/@font-face/)
      expect(styleContent).toMatch(/font-family/)

      const srcMatch = styleContent.match(/src:\s*url\(([^)]+)\)/)
      expect(srcMatch).toBeTruthy()

      const fontUrl = srcMatch![1].replace(/['"]/g, '')
      expect(fontUrl).toMatch(/^\//)

      const res = await fetch(next.url + fontUrl)
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toContain('font')
    })
  })
})
