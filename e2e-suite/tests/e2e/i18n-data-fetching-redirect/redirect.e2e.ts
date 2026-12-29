// Ported from test/e2e/i18n-data-fetching-redirect/redirect.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

// TODO: investigate tests failures on deploy
test.describe('i18n-data-fetching-redirect', () => {
  const next = createNextApp({
    source: 'test/e2e/i18n-data-fetching-redirect/redirect.test.ts',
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

  test.describe('Redirect to another locale', () => {
    test.each([
      { path: 'gssp-redirect', fromLocale: 'en', toLocale: 'sv' },
      { path: 'gssp-redirect', fromLocale: 'sv', toLocale: 'en' },
      { path: 'gsp-blocking-redirect', fromLocale: 'en', toLocale: 'sv' },
      { path: 'gsp-blocking-redirect', fromLocale: 'sv', toLocale: 'en' },
      { path: 'gsp-fallback-redirect', fromLocale: 'en', toLocale: 'sv' },
      { path: 'gsp-fallback-redirect', fromLocale: 'sv', toLocale: 'en' },
    ])('$path $fromLocale -> $toLocale', async ({ path, fromLocale, toLocale }, { browser }) => {
      await openPage(browser, next, `/${fromLocale}/${path}/${toLocale}`)

      await expect
        .poll(() => browser.evaluate(() => window.location.pathname), { timeout: 30_000 })
        .toBe(`/${toLocale}/home`)
      await expect(browser.locator('#router-locale')).toHaveText(toLocale)
      await expect(browser.locator('#router-pathname')).toHaveText('/home')
      await expect(browser.locator('#router-as-path')).toHaveText('/home')
    })

    test.each([
      { path: 'gssp-redirect', fromLocale: 'en', toLocale: 'sv' },
      { path: 'gssp-redirect', fromLocale: 'sv', toLocale: 'en' },
      { path: 'gsp-blocking-redirect', fromLocale: 'en', toLocale: 'sv' },
      { path: 'gsp-blocking-redirect', fromLocale: 'sv', toLocale: 'en' },
      { path: 'gsp-fallback-redirect', fromLocale: 'en', toLocale: 'sv' },
      { path: 'gsp-fallback-redirect', fromLocale: 'sv', toLocale: 'en' },
    ])(
      'next/link $path $fromLocale -> $toLocale',
      async ({ path, fromLocale, toLocale }, { browser }) => {
        await openPage(browser, next, `/${fromLocale}`)
        await browser.evaluate('window.beforeNav = 1')

        await browser.locator(`#to-${path}-${toLocale}`).click()

        await expect
          .poll(() => browser.evaluate(() => window.location.pathname), { timeout: 30_000 })
          .toBe(`/${toLocale}/home`)

        expect(await browser.evaluate('window.beforeNav')).toBe(1)
        await expect(browser.locator('#router-locale')).toHaveText(toLocale)
        await expect(browser.locator('#router-pathname')).toHaveText('/home')
        await expect(browser.locator('#router-as-path')).toHaveText('/home')
      }
    )
  })
})
