// Ported from test/e2e/app-dir/dynamic-css/index.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app dir - dynamic css', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/dynamic-css/index.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (pathname: string, init?: RequestInit) =>
    cheerio.load(await (await fetch(next.url + pathname, init)).text())

  test('should preload all chunks of dynamic component during SSR', async () => {
    const $ = await render$('/ssr')
    const cssLinks = $('link[rel="stylesheet"][data-precedence="dynamic"]')
    expect(cssLinks.attr('href')).toContain('.css')

    const preloadJsChunks = $('link[rel="preload"]')
    expect(preloadJsChunks.attr('as')).toBe('script')
    expect(preloadJsChunks.attr('fetchpriority')).toContain(`low`)
  })

  test('should preload css of nested dynamic components during SSR', async () => {
    const $ = await render$('/nested')
    const cssLinks = $('link[rel="stylesheet"][data-precedence="dynamic"]')
    expect(cssLinks.length).toBe(2)
  })

  test('should only apply corresponding css for page loaded that /ssr', async ({ browser }) => {
    await openPage(browser, next, '/ssr')
    await expect(async () => {
      expect(
        await browser.evaluate(`window.getComputedStyle(document.querySelector('.text')).color`)
      ).toBe('rgb(255, 0, 0)')
      // Default border width, which is not effected by bar.css that is not loaded in /ssr
      expect(
        await browser.evaluate(
          `window.getComputedStyle(document.querySelector('.text')).borderWidth`
        )
      ).toBe('0px')
    }).toPass({ timeout: 3_000 })
  })

  test('should only apply corresponding css for page loaded in edge runtime', async ({
    browser,
  }) => {
    await openPage(browser, next, '/ssr/edge')
    await expect(async () => {
      expect(
        await browser.evaluate(`window.getComputedStyle(document.querySelector('.text')).color`)
      ).toBe('rgb(255, 0, 0)')
      // Default border width, which is not effected by bar.css that is not loaded in /ssr
      expect(
        await browser.evaluate(
          `window.getComputedStyle(document.querySelector('.text')).borderWidth`
        )
      ).toBe('0px')
    }).toPass({ timeout: 3_000 })
  })

  test('should only apply corresponding css for page loaded that /another', async ({ browser }) => {
    await openPage(browser, next, '/another')
    await expect(async () => {
      expect(
        await browser.evaluate(`window.getComputedStyle(document.querySelector('.text')).color`)
      ).not.toBe('rgb(255, 0, 0)')
      // Default border width, which is not effected by bar.css that is not loaded in /ssr
      expect(
        await browser.evaluate(
          `window.getComputedStyle(document.querySelector('.text')).borderWidth`
        )
      ).toBe('1px')
    }).toPass({ timeout: 3_000 })
  })

  test('should not throw with accessing to ALS in preload css', async () => {
    const output = await next.get<string>('cliOutput')
    expect(output).not.toContain('was called outside a request scope')
  })
})
