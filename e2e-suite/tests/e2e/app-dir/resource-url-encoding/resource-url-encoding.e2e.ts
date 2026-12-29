// Ported from test/e2e/app-dir/resource-url-encoding/resource-url-encoding.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { computedCss } from '../../../../support/page.ts'

const source = 'test/e2e/app-dir/resource-url-encoding/resource-url-encoding.test.ts'

// TODO: fix test case in webpack
// It's failing with `Could not find the module ".../app/client#component.tsx#" in the React Client Manifest. This is probably a bug in the React Server Components bundler.`
const skip = !isTurbopack && 'fails with webpack: missing module in the React Client Manifest'

test.describe('scripts', () => {
  const next = createNextApp({ source })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  for (const routerType of ['app', 'pages']) {
    test(`encodes characters in ${routerType} router`, { skip }, async ({ browser }) => {
      await openPage(browser, next, routerType === 'app' ? '/' : '/pages')
      await expect(browser.locator('p').first()).toHaveText('hello world')
      const scripts = await browser.evaluate(() =>
        [...document.querySelectorAll('script')].map((script) => script.src)
      )
      expect(scripts.length).toBeGreaterThan(0)
      for (const src of scripts) {
        expect(src).not.toContain('#')
        expect(src).not.toContain('[')
      }
    })
  }
})

test.describe('styles', () => {
  const next = createNextApp({ source })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  for (const routerType of ['app', 'pages']) {
    test(`encodes characters in ${routerType} router`, { skip }, async ({ browser }) => {
      await openPage(browser, next, routerType === 'app' ? '/' : '/pages')

      await browser.locator('body').waitFor({ timeout: 5_000 })
      expect(await computedCss(browser, 'body', 'background-color')).toBe('rgb(0, 0, 255)')

      const stylesheets = await browser.evaluate(() =>
        [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map(
          (stylesheet) => stylesheet.href
        )
      )
      expect(stylesheets.length).toBeGreaterThan(0)
      for (const href of stylesheets) {
        expect(href).not.toContain('#')
        expect(href).not.toContain('[')
      }
    })
  }
})
