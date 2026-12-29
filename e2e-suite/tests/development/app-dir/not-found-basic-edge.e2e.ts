// Ported from test/development/app-dir/not-found-basic-edge.test.ts
// Inlines registerEdgeTests() from test/e2e/app-dir/not-found/basic-utils.ts
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

/** `elementByCss(selector).text()`: one read of the first match, once it is visible. */
async function text(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return (await element.textContent())!
}

test.describe('app dir - not-found - basic', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/not-found-basic-edge.test.ts',
    setup: { files: fileRef('../../e2e/app-dir/not-found/basic') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('with runtime = edge', () => {
    let originalLayout = ''

    test.beforeAll(async () => {
      await next.call('stop')
      originalLayout = await next.call<string>('readFile', 'app/layout.js')
      await next.patchFile('app/layout.js', `export const runtime = 'edge'\n${originalLayout}`)
      await next.call('start')
    })
    test.afterAll(async () => {
      await next.patchFile('app/layout.js', originalLayout)
    })

    test('should return 404 status if notFound() is called in shell', async () => {
      const res = await fetch(next.url + '/shell-not-found')

      expect(res.status).toBe(404)
      expect(await res.text()).toContain('"noindex"')
    })

    test('should use the not-found page for non-matching routes', async ({ browser }) => {
      await openPage(browser, next, '/random-content')
      expect(await text(browser, 'h1')).toContain('Root Not Found')
      // should contain root layout content
      expect(await text(browser, '#layout-nav')).toBe('Navbar')
    })

    test('should match dynamic route not-found boundary correctly', async ({ browser }) => {
      // `/dynamic` display works
      await openPage(browser, next, '/dynamic')
      expect(await text(browser, 'main')).toBe('dynamic')

      // `/dynamic/404` calling notFound() will match the same level not-found boundary
      await openPage(browser, next, '/dynamic/404')
      expect(await text(browser, '#not-found')).toBe('dynamic/[id] not found')

      await openPage(browser, next, '/dynamic/123')
      expect(await text(browser, '#page')).toBe('dynamic [id]')
    })

    test('should escalate notFound to parent layout if no not-found boundary present in current layer', async ({
      browser,
    }) => {
      await openPage(browser, next, '/dynamic-layout-without-not-found')
      expect(await text(browser, 'h1')).toBe('Dynamic with Layout')

      // no not-found boundary in /dynamic-layout-without-not-found, escalate to parent layout to render root not-found
      await openPage(browser, next, '/dynamic-layout-without-not-found/404')
      expect(await text(browser, 'h1')).toBe('Root Not Found')

      await openPage(browser, next, '/dynamic-layout-without-not-found/123')
      expect(await text(browser, '#page')).toBe('dynamic-layout-without-not-found [id]')
    })

    if (isNextDev) {
      test('should not reload the page', async ({ browser }) => {
        await openPage(browser, next, '/random-content')
        const timestamp = await text(browser, '#timestamp')

        await setTimeout(3000)

        await expect
          .poll(() => text(browser, '#timestamp'), { timeout: 30_000, intervals: [1_000] })
          .toBe(timestamp)
      })
    }
  })
})
