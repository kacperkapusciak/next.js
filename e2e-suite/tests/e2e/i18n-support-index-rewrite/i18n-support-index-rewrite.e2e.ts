// Ported from test/e2e/i18n-support-index-rewrite/i18n-support-index-rewrite.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Custom routes i18n support index rewrite', () => {
  const next = createNextApp({
    source: 'test/e2e/i18n-support-index-rewrite/i18n-support-index-rewrite.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const locales = ['nl-NL', 'nl-BE', 'nl', 'fr-BE', 'fr', 'en']

  test('should rewrite index route correctly', async () => {
    for (const locale of locales) {
      const res = await fetch(`${next.url}/${locale === 'en' ? '' : locale}`)
      const $ = cheerio.load(await res.text())

      expect(JSON.parse($('#props').text())).toEqual({
        params: {
          slug: ['company', 'about-us'],
        },
        locale,
        hello: 'world',
      })
    }
  })

  test('should handle index rewrite on client correctly', async ({ browser }) => {
    for (const locale of locales) {
      await openPage(browser, next, `${locale === 'en' ? '' : `/${locale}`}/hello`)

      expect(JSON.parse((await browser.locator('#props').textContent()) ?? '')).toEqual({
        params: {
          slug: ['hello'],
        },
        locale,
        hello: 'world',
      })
      await browser.evaluate(`(function() {
        window.beforeNav = 1
        window.next.router.push('/')
      })()`)

      await expect
        .poll(
          async () => {
            const html = await browser.evaluate(() => document.documentElement.innerHTML)
            return JSON.parse(cheerio.load(html)('#props').text())
          },
          { timeout: 3000 }
        )
        .toEqual({
          params: {
            slug: ['company', 'about-us'],
          },
          locale,
          hello: 'world',
        })

      expect(await browser.evaluate('window.beforeNav')).toBe(1)
    }
  })
})
