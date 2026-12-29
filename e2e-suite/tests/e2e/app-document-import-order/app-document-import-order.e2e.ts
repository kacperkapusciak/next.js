// Ported from test/e2e/app-document-import-order/app-document-import-order.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isTurbopack, type NextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

async function render$(next: NextApp, pathname: string) {
  return cheerio.load(await (await fetch(next.url + pathname)).text())
}

test.describe('Root components import order', () => {
  const next = createNextApp({
    source: 'test/e2e/app-document-import-order/app-document-import-order.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('root components should be imported in order _document > _app > page to respect side effects', async () => {
    const $ = await render$(next, '/')

    const expectSideEffectsOrder = ['_document', '_app', 'page']
    const sideEffectCalls = $('.side-effect-calls')

    Array.from(sideEffectCalls).forEach((sideEffectCall, index) => {
      expect($(sideEffectCall).text()).toEqual(expectSideEffectsOrder[index])
    })
  })

  test('loads modules shared by _app and the page only once', async ({ browser }) => {
    const requests: Set<string> = new Set()
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        page.on('request', (request) => {
          const url = new URL(request.url(), next.url)
          if (url.pathname.startsWith('/_next/static/') && url.pathname.endsWith('.js')) {
            requests.add(url.href)
          }
        })
      },
    })

    const chunks = await Promise.all(
      [...requests].map((url) => fetch(url).then((response) => response.text()))
    )
    const matchingChunks = chunks.filter((chunk) => chunk.includes('APP_PAGE_SHARED_MODULE_MARKER'))

    expect(matchingChunks.length).toBe(1)
  })

  // Test relies on webpack splitChunks overrides.
  test(
    '_app chunks should be attached to the dom before page chunks',
    { skip: isTurbopack && 'relies on webpack splitChunks overrides' },
    async () => {
      const $ = await render$(next, '/')

      const requiredByRegex = /^\/_next\/static\/chunks\/(requiredBy\w*).*\.js/
      const chunks = Array.from($('head').contents())
        .filter(
          (child: any) =>
            child.type === 'script' &&
            child.name === 'script' &&
            child.attribs.src.match(requiredByRegex)
        )
        .map((child: any) => child.attribs.src.match(requiredByRegex)[1])

      const requiredByAppIndex = chunks.indexOf('requiredByApp')
      const requiredByPageIndex = chunks.indexOf('requiredByPage')

      expect(requiredByAppIndex).toBeLessThan(requiredByPageIndex)
    }
  )
})
