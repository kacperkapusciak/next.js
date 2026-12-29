// Ported from test/e2e/esm-externals/esm-externals.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

function normalize(str: string | null) {
  return str!.replace(/<!-- -->/g, '')
}

test.describe('esm-externals', () => {
  const next = createNextApp({ source: 'test/e2e/esm-externals/esm-externals.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  // Pages
  for (const url of ['/static', '/ssr', '/ssg']) {
    test.describe(`pages url ${url}`, () => {
      // For invalid esm packages that have "import" pointing to a non-esm-flagged module
      // webpack is using the CJS version instead, but Turbopack is opting out of
      // externalizing and bundling the non-esm-flagged module.
      const expectedHtml = () =>
        next.isTurbopack
          ? 'Hello World+World+World+World+World+World'
          : url === '/static'
            ? 'Hello World+World+Alternative+World+World+World'
            : 'Hello World+World+Alternative+World+World+Alternative'

      // On the client side, webpack always bundles, so it uses the non-esm-flagged module too.
      const expectedText = () =>
        next.isTurbopack || url === '/static'
          ? 'Hello World+World+World+World+World+World'
          : 'Hello World+World+World+World+World+Alternative'

      test('should return the correct SSR HTML', async () => {
        const $ = await render$(url)
        const body = $('body p').html()
        expect(normalize(body)).toEqual(expectedHtml())
      })

      test('should render the correct page', async ({ browser }) => {
        await openPage(browser, next, url)
        await expect(browser.locator('body p').first()).toHaveText(expectedText())
      })
    })
  }

  // App dir
  for (const url of ['/server', '/client']) {
    test.describe(`app dir url ${url}`, () => {
      const expectedHtml = () =>
        next.isTurbopack ? 'Hello World+World+World' : 'Hello World+World+Alternative'

      const expectedText = () =>
        next.isTurbopack
          ? 'Hello World+World+World'
          : url === '/client'
            ? 'Hello World+World+World'
            : 'Hello World+World+Alternative'

      test('should return the correct SSR HTML', async () => {
        const $ = await render$(url)
        const body = $('body > p').html()
        expect(normalize(body)).toEqual(expectedHtml())
      })

      test('should render the correct page', async ({ browser }) => {
        await openPage(browser, next, url)
        await expect(browser.locator('body > p').first()).toHaveText(expectedText())
      })
    })
  }
})
