// Ported from test/e2e/i18n-support-custom-error/i18n-support-custom-error.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { livePage } from '../../../support/live-page.ts'
import { openPage } from '../../../support/open.ts'

async function readText(browser: Browser, selector: string, timeout = 5_000) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout })
  return (await element.textContent())!
}

test.describe('Custom routes i18n custom error', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/i18n-support-custom-error/i18n-support-custom-error.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const locales = ['en', 'fr', 'de', 'it']

  test('should localized [slug] routes render correctly', async ({ browser }) => {
    for (const locale of locales) {
      await openPage(browser, next, `${locale === 'en' ? '' : `/${locale}`}/my-custom-path-1`)

      expect(JSON.parse(await readText(browser, '#props'))).toEqual({
        locale,
        params: {
          slug: 'my-custom-path-1',
        },
        title: 'my-custom-path-1',
      })
    }
  })

  test('handle custom http status maintaining locale props in custom _error page', async ({
    browser,
  }) => {
    for (const locale of locales) {
      await openPage(browser, next, `${locale === 'en' ? '' : `/${locale}`}/my-custom-gone-path`)

      expect(JSON.parse(await readText(browser, '#error-props'))).toEqual(
        expect.objectContaining({
          locale,
          statusCode: 410,
        })
      )
    }
  })

  test('handle default http status maintaining locale props in custom _error page', async ({
    browser,
  }) => {
    for (const locale of locales) {
      await openPage(
        browser,
        next,
        `${locale === 'en' ? '' : `/${locale}`}/my-custom-gone-path/other-path`
      )

      expect(JSON.parse(await readText(browser, '#error-props'))).toEqual(
        expect.objectContaining({
          locale,
          statusCode: 404,
        })
      )
    }
  })

  test('should work also on client side routing', async ({ browser }) => {
    for (const locale of locales) {
      await openPage(browser, next, `${locale === 'en' ? '' : `/${locale}`}/my-custom-path-1`)

      expect(JSON.parse(await readText(browser, '#props'))).toEqual(
        expect.objectContaining({
          locale,
          params: { slug: 'my-custom-path-1' },
          title: 'my-custom-path-1',
        })
      )

      await browser.evaluate('window.next.router.push("/my-custom-path-2")')

      await expect(async () => {
        expect(JSON.parse(await readText(browser, '#props'))).toEqual(
          expect.objectContaining({
            locale,
            params: { slug: 'my-custom-path-2' },
            title: 'my-custom-path-2',
          })
        )
      }).toPass({ timeout: 3_000 })

      // The push can leave the page, and the old `eval()` ignored the lost context.
      await browser.evaluate('window.next.router.push("/my-custom-gone-path")').catch(() => null)
      await livePage().waitForLoadState()

      await expect(async () => {
        expect(JSON.parse(await readText(browser, '#error-props'))).toEqual(
          expect.objectContaining({
            locale,
          })
        )
      }).toPass({ timeout: 3_000 })
    }
  })
})
