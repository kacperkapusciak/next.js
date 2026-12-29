// Ported from test/e2e/app-dir/ecmascript-features/webpack/ecmascript-features-webpack.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe(
  'ecmascript-features webpack',
  { skip: process.env.IS_TURBOPACK_TEST ? 'webpack only' : false },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/ecmascript-features/webpack/ecmascript-features-webpack.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    // Recommended for tests that check HTML. Cheerio is a HTML parser that has a jQuery like API.
    test('should work using cheerio', async () => {
      const $ = cheerio.load(await (await fetch(next.url + '/')).text())
      expect(JSON.parse($('#values-to-check').text())).toEqual({
        privateField: 10,
        privateFieldWithInitializer: 11,
        privateStaticFieldWithInitializer: 12,
        privateStaticMethod: 12,
        privateMethodInThis: true,
        exportAs: 1,
        // regex: true,
        importWith: 'Hello World',
      })

      // TODO: `export { x as "abc" }` (export as string) is not supported in webpack yet.
      // const $1 = await next.render$('/export-as-string')
      // expect(JSON.parse($1('#values-to-check').text())).toEqual({
      //   exportAsString: 1,
      // })
    })

    // Recommended for tests that need a full browser
    test('should work using browser', async ({ browser }) => {
      await openPage(browser, next, '/')
      expect(JSON.parse((await browser.locator('#values-to-check').textContent()) ?? '')).toEqual({
        privateField: 10,
        privateFieldWithInitializer: 11,
        privateStaticFieldWithInitializer: 12,
        privateStaticMethod: 12,
        privateMethodInThis: true,
        exportAs: 1,
        // regex: true,
        importWith: 'Hello World',
      })

      // TODO: `export { x as "abc" }` (export as string) is not supported in webpack yet.
      // const browser2 = await next.browser('/export-as-string')
      // expect(
      //   JSON.parse(await browser2.elementByCss('#values-to-check').text())
      // ).toEqual({
      //   exportAsString: 1,
      // })
    })
  }
)
