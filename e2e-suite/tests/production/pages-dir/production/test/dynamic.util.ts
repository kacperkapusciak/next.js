import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import type { NextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { computedCss, innerText } from '../../../../../support/page.ts'

const expectBody = (browser: Browser, pattern: RegExp) =>
  expect.poll(() => innerText(browser, 'body'), { timeout: 30_000 }).toMatch(pattern)

// These tests are similar to ../../basic/test/dynamic.js
export default (next: NextApp) => {
  const get$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  test.describe('Dynamic import', () => {
    test.describe('default behavior', () => {
      test('should render dynamic import components', async () => {
        const $ = await get$('/dynamic/ssr')
        expect($('body').text()).toMatch(/Hello World 1/)
      })

      test('should render one dynamically imported component and load its css files', async () => {
        const $ = await get$('/dynamic/css')
        const cssFiles = $('link[rel=stylesheet]')
        expect(cssFiles.length).toBe(1)
      })

      test('should render three dynamically imported components and load their css files', async () => {
        const $ = await get$('/dynamic/many-dynamic-css')
        const cssFiles = $('link[rel=stylesheet]')
        expect(cssFiles.length).toBe(3)
      })

      test('should bundle two css modules for one dynamically imported component into one css file', async () => {
        const $ = await get$('/dynamic/many-css-modules')
        const cssFiles = $('link[rel=stylesheet]')
        expect(cssFiles.length).toBe(1)
      })

      test('should bundle two css modules for nested components into one css file', async () => {
        const $ = await get$('/dynamic/nested-css')
        const cssFiles = $('link[rel=stylesheet]')
        expect(cssFiles.length).toBe(1)
      })

      test('should not remove css styles for same css file between page transitions', async ({
        browser,
      }) => {
        await openPage(browser, next, '/dynamic/pagechange1')
        await expectBody(browser, /PageChange1/)
        await browser.locator('#with-css').first().waitFor({ timeout: 5_000 })
        const css1 = await computedCss(browser, '#with-css', 'display')
        expect(css1).toBe('flex')
        await browser.evaluate(`void window.next.router.push('/dynamic/pagechange2')`)
        await expectBody(browser, /PageChange2/)
        await browser.locator('#with-css').first().waitFor({ timeout: 5_000 })
        const css2 = await computedCss(browser, '#with-css', 'display')
        expect(css2).toBe(css1)
      })

      test('should output correct css even in case of three css module files while one is shared across files', async ({
        browser,
      }) => {
        await openPage(browser, next, '/dynamic/shared-css-module')
        await browser.locator('#with-css').first().waitFor({ timeout: 5_000 })
        await expect
          .poll(() => computedCss(browser, '#with-css', 'color'), { timeout: 30_000 })
          .toBe('rgb(0, 0, 0)')
        await browser.locator('#with-css-2').first().waitFor({ timeout: 5_000 })
        await expect
          .poll(() => computedCss(browser, '#with-css-2', 'color'), { timeout: 30_000 })
          .toBe('rgb(0, 0, 0)')
      })

      test('should render one dynamically imported component without any css files', async () => {
        const $ = await get$('/dynamic/no-css')
        const cssFiles = $('link[rel=stylesheet]')
        expect(cssFiles.length).toBe(0)
      })

      test('should render even there are no physical chunk exists', async ({ browser }) => {
        await openPage(browser, next, '/dynamic/no-chunk')
        await expectBody(browser, /Welcome, normal/)
        await expectBody(browser, /Welcome, dynamic/)
      })
    })
    test.describe('ssr:false option', () => {
      test('should not render loading on the server side', async () => {
        const $ = await get$('/dynamic/no-ssr')
        expect($('body').text()).not.toContain('loading...')
      })

      test('should render the component on client side', async ({ browser }) => {
        await openPage(browser, next, '/dynamic/no-ssr')
        await expectBody(browser, /Hello World 1/)
      })
    })

    test.describe('ssr:true option', () => {
      test('should render the component on the server side', async () => {
        const $ = await get$('/dynamic/ssr-true')
        expect($('p').text()).toBe('Hello World 1')
      })

      test('should render the component on client side', async ({ browser }) => {
        await openPage(browser, next, '/dynamic/ssr-true')
        await expectBody(browser, /Hello World 1/)
      })
    })

    test.describe('custom loading', () => {
      test('should render custom loading on the server side when `ssr:false` and `loading` is provided', async () => {
        const $ = await get$('/dynamic/no-ssr-custom-loading')
        expect($('p').text()).toBe('LOADING')
      })

      test('should render the component on client side', async ({ browser }) => {
        await openPage(browser, next, '/dynamic/no-ssr-custom-loading')
        await expectBody(browser, /Hello World 1/)
      })
    })
  })
}
