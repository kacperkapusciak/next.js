// Ported from test/e2e/i18n-data-fetching-redirect/redirect-from-context.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const redirects = [
  { path: 'gssp-redirect', locale: 'en' },
  { path: 'gssp-redirect', locale: 'sv' },
  { path: 'gsp-blocking-redirect', locale: 'en' },
  { path: 'gsp-blocking-redirect', locale: 'sv' },
  { path: 'gsp-fallback-redirect', locale: 'en' },
  { path: 'gsp-fallback-redirect', locale: 'sv' },
]

test.describe('i18n-data-fetching-redirect', () => {
  const next = createNextApp({
    source: 'test/e2e/i18n-data-fetching-redirect/redirect-from-context.test.ts',
    setup: {
      files: {
        pages: fileRef('app/pages'),
        'next.config.js': fileRef('app/next.config.js'),
      },
      dependencies: {},
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('Redirect to locale from context', () => {
    test.each(redirects)('$path $locale', async ({ path, locale }, { browser }) => {
      await openPage(browser, next, `/${locale}/${path}/from-ctx`)

      await expect
        .poll(() => browser.evaluate(() => window.location.pathname), { timeout: 30_000 })
        .toBe(`/${locale}/home`)
      await expect(browser.locator('#router-locale')).toHaveText(locale)
      await expect(browser.locator('#router-pathname')).toHaveText('/home')
      await expect(browser.locator('#router-as-path')).toHaveText('/home')
    })

    test.each(redirects)('next/link $path $locale', async ({ path, locale }, { browser }) => {
      await openPage(browser, next, `/${locale}`)
      await browser.evaluate('window.beforeNav = 1')

      await browser.locator(`#to-${path}-from-ctx`).click()

      await expect
        .poll(() => browser.evaluate(() => window.location.pathname), { timeout: 30_000 })
        .toBe(`/${locale}/home`)

      expect(await browser.evaluate<number>('window.beforeNav')).toBe(1)
      await expect(browser.locator('#router-locale')).toHaveText(locale)
      await expect(browser.locator('#router-pathname')).toHaveText('/home')
      await expect(browser.locator('#router-as-path')).toHaveText('/home')
    })
  })
})
