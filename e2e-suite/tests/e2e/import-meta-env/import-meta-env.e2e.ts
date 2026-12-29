// Ported from test/e2e/import-meta-env/import-meta-env.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe(
  'import.meta.env',
  {
    skip:
      process.env.IS_WEBPACK_TEST || process.env.NEXT_RSPACK
        ? 'the source skips webpack and Rspack'
        : false,
  },
  () => {
    const next = createNextApp({
      source: 'test/e2e/import-meta-env/import-meta-env.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('exposes built-in environment values on the server and client', async ({ browser }) => {
      await openPage(browser, next, '/docs')
      const expectedMode = isNextDev ? 'development' : 'production'

      expect(
        JSON.parse((await browser.locator('#server-env dd').first().textContent())!)
      ).toEqual({
        DEV: isNextDev,
        PROD: !isNextDev,
        MODE: expectedMode,
        BASE_URL: '/docs/',
        SSR: true,
      })
      expect(
        JSON.parse((await browser.locator('#client-env dd').first().textContent())!)
      ).toEqual({
        DEV: isNextDev,
        PROD: !isNextDev,
        MODE: expectedMode,
        BASE_URL: '/docs/',
        SSR: false,
      })
    })

    test('supports static bracket access and unknown properties', async ({ browser }) => {
      await openPage(browser, next, '/docs')
      const $ = cheerio.load(await (await fetch(next.url + '/docs')).text())
      const expectedMode = isNextDev ? 'development' : 'production'

      expect($('#server-env dd').eq(1).text()).toBe(expectedMode)
      expect($('#server-env dd').eq(2).text()).toBe('undefined')
      await expect(browser.locator('#client-env dd:nth-of-type(2)')).toHaveText(expectedMode)
      await expect(browser.locator('#client-env dd:nth-of-type(3)')).toHaveText('undefined')
    })
  }
)
