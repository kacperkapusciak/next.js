// Ported from test/e2e/app-dir/ecmascript-features/turbopack/ecmascript-features-turbopack.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

const values = {
  privateField: 10,
  privateFieldWithInitializer: 11,
  privateStaticFieldWithInitializer: 12,
  privateStaticMethod: 12,
  privateMethodInThis: true,
  exportAs: 1,
  // regex: true,
  importWith: 'Hello World',
}

test.describe(
  'ecmascript-features turbopack',
  { skip: process.env.IS_TURBOPACK_TEST ? false : 'Turbopack-only test' },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/app-dir/ecmascript-features/turbopack/ecmascript-features-turbopack.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const render$ = async (path: string) =>
      cheerio.load(await (await fetch(next.url + path)).text())

    test('should work using cheerio', async () => {
      const $ = await render$('/')
      expect(JSON.parse($('#values-to-check').text())).toEqual(values)

      const $1 = await render$('/export-as-string')
      expect(JSON.parse($1('#values-to-check').text())).toEqual({
        exportAsString: 1,
      })
    })

    test('should work using browser', async ({ browser }) => {
      await openPage(browser, next, '/')
      expect(JSON.parse((await browser.locator('#values-to-check').textContent())!)).toEqual(values)

      await openPage(browser, next, '/export-as-string')
      expect(JSON.parse((await browser.locator('#values-to-check').textContent())!)).toEqual({
        exportAsString: 1,
      })
    })
  }
)
