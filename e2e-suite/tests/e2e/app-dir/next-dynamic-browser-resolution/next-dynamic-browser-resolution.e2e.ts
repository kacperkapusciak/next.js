// Ported from test/e2e/app-dir/next-dynamic-browser-resolution/next-dynamic-browser-resolution.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const BROWSER_TARGETS = {
  '#dual-impl': 'DUAL_IMPL_BROWSER_TARGET',
  '#dual-alias': 'DUAL_ALIAS_BROWSER_TARGET',
}
const DEFAULT_TARGETS = {
  '#dual-impl': 'DUAL_IMPL_DEFAULT_TARGET',
  '#dual-alias': 'DUAL_ALIAS_DEFAULT_TARGET',
}

test.describe('next-dynamic-browser-resolution', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/next-dynamic-browser-resolution/next-dynamic-browser-resolution.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (pathname: string) =>
    cheerio.load(await (await fetch(next.url + pathname)).text())

  // Returns the content of every JavaScript file the HTML references, either as
  // a script or as a preload.
  async function getReferencedScripts(pathname: string) {
    const $ = await render$(pathname)
    const urls = new Set<string>()
    $('script[src]').each((_, el) => {
      urls.add($(el).attr('src')!)
    })
    $('link[href]').each((_, el) => {
      const href = $(el).attr('href')!
      if (href.split('?')[0].endsWith('.js')) {
        urls.add(href)
      }
    })
    return Promise.all(
      [...urls].map(async (url) => {
        const res = await fetch(new URL(url, next.url))
        return { url, content: await res.text() }
      })
    )
  }

  for (const { name, ssr, noSsr } of [
    { name: 'app router', ssr: '/ssr', noSsr: '/no-ssr' },
    { name: 'pages router', ssr: '/pages-ssr', noSsr: '/pages-no-ssr' },
  ]) {
    test.describe(name, () => {
      test.each([noSsr, ssr])(
        'should render the browser targets in the browser for %s',
        async (pathname, { browser }) => {
          await openPage(browser, next, pathname)
          for (const [selector, target] of Object.entries(BROWSER_TARGETS)) {
            await expect(browser.locator(selector)).toHaveText(target, { timeout: 3000 })
          }
        }
      )

      test('should execute the default targets when server rendering', async () => {
        const $ = await render$(ssr)
        for (const [selector, target] of Object.entries(DEFAULT_TARGETS)) {
          expect($(selector).attr('data-impl')).toBe(target)
        }
      })

      test('should not render the dynamic components on the server with ssr: false', async () => {
        const $ = await render$(noSsr)
        for (const selector of Object.keys(DEFAULT_TARGETS)) {
          expect($(selector).length).toBe(0)
        }
      })

      test('should preload the browser targets when server rendering', async () => {
        const scripts = await getReferencedScripts(ssr)
        for (const target of Object.values(BROWSER_TARGETS)) {
          expect(scripts.filter(({ content }) => content.includes(target)).length).toBeGreaterThan(
            0
          )
        }
      })

      test.each([noSsr, ssr])(
        'should only send the browser targets to the browser for %s',
        async (pathname) => {
          const scripts = await getReferencedScripts(pathname)
          expect(scripts.length).toBeGreaterThan(0)
          const leaked = scripts
            .filter(({ content }) =>
              Object.values(DEFAULT_TARGETS).some((target) => content.includes(target))
            )
            .map(({ url }) => url)
          expect(leaked).toEqual([])
        }
      )
    })
  }
})
