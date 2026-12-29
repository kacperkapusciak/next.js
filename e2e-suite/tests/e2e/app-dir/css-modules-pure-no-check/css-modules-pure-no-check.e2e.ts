// Ported from test/e2e/app-dir/css-modules-pure-no-check/css-modules-pure-no-check.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('css-modules-pure-no-check', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/css-modules-pure-no-check/css-modules-pure-no-check.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should apply styles correctly', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#my-div').waitFor({ timeout: 5000 })
    const fontWeight = await browser.evaluate(
      () => getComputedStyle(document.querySelector('#my-div')!).fontWeight
    )

    expect(fontWeight).toBe('700')
  })

  if (!isNextDev) {
    test('should have emitted a CSS file', async () => {
      const html = await (await fetch(next.url + '/')).text()
      const $html = cheerio.load(html)

      const cssLink = $html('link[rel="stylesheet"]')
      expect(cssLink.length).toBe(1)
      const cssHref = cssLink[0].attribs['href']

      const res = await fetch(new URL(cssHref, next.url))
      const cssCode = await res.text()

      expect(cssCode).toContain(`.global{font-weight:700}`)
      expect(cssCode).toContain(`::view-transition-old(root){animation-duration:.3s}`)
    })
  }
})
