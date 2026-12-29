// Ported from test/e2e/i18n-ignore-redirect-source-locale/redirects-with-basepath.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const locales = ['', '/en', '/sv', '/nl']

test.describe('i18n-ignore-redirect-source-locale with basepath', () => {
  const next = createNextApp({
    source: 'test/e2e/i18n-ignore-redirect-source-locale/redirects-with-basepath.test.ts',
    setup: {
      files: {
        pages: fileRef('app/pages'),
        // The source's `nextConfig` has a function, which cannot cross to the
        // host process, so this is the file `nextTestSetup` would write from it.
        'next.config.js': `module.exports = {
    basePath: '/basepath',
    i18n: {
      locales: ['en', 'sv', 'nl'],
      defaultLocale: 'en',
    },
    async redirects() {
      return [
        {
          source: '/:locale/to-sv',
          destination: '/sv/newpage',
          permanent: false,
          locale: false,
        },
        {
          source: '/:locale/to-en',
          destination: '/en/newpage',
          permanent: false,
          locale: false,
        },
        {
          source: '/:locale/to-slash',
          destination: '/newpage',
          permanent: false,
          locale: false,
        },
        {
          source: '/:locale/to-same',
          destination: '/:locale/newpage',
          permanent: false,
          locale: false,
        },
      ]
    },
  }
`,
      },
      dependencies: {},
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.each(locales)(
    'get redirected to the new page, from: %s to: sv',
    async (locale, { browser }) => {
      await openPage(browser, next, `/basepath/${locale}/to-sv`)
      await expect(browser.locator('#current-locale')).toHaveText('sv', { timeout: 3_000 })
    }
  )

  test.each(locales)(
    'get redirected to the new page, from: %s to: en',
    async (locale, { browser }) => {
      await openPage(browser, next, `/basepath/${locale}/to-en`)
      await expect(browser.locator('#current-locale')).toHaveText('en', { timeout: 3_000 })
    }
  )

  test.each(locales)(
    'get redirected to the new page, from: %s to: /',
    async (locale, { browser }) => {
      await openPage(browser, next, `/basepath/${locale}/to-slash`)
      await expect(browser.locator('#current-locale')).toHaveText('en', { timeout: 3_000 })
    }
  )

  test.each(locales)(
    'get redirected to the new page, from and to: %s',
    async (locale, { browser }) => {
      await openPage(browser, next, `/basepath/${locale}/to-same`)
      await expect(browser.locator('#current-locale')).toHaveText(
        locale === '' ? 'en' : locale.slice(1),
        { timeout: 3_000 }
      )
    }
  )
})
