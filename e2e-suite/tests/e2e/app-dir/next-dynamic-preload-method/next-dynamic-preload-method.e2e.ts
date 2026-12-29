// Ported from test/e2e/app-dir/next-dynamic-preload-method/next-dynamic-preload-method.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('next-dynamic-preload-method', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/next-dynamic-preload-method/next-dynamic-preload-method.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  for (const [router, pathname] of [
    ['App Router', '/app-preload'],
    ['Pages Router', '/pages-preload'],
  ]) {
    test.describe(router, () => {
      test('does not load an ssr: false module when preloaded on the server', async () => {
        const $ = cheerio.load(await (await fetch(next.url + pathname)).text())
        expect($('#ssr-false-loaded-on-server').text()).toBe('false')
      })

      test('loads the module once and reuses the load when rendering', async ({ browser }) => {
        await openPage(browser, next, pathname)

        await expect(browser.locator('#preload-type')).toHaveText('function')
        expect(await browser.evaluate('window.__loadCount ?? 0')).toBe(0)

        await browser.locator('#preload').click()
        // `preload()` resolves to `undefined`.
        await expect(browser.locator('#preloaded')).toHaveText('undefined', { timeout: 10_000 })
        expect(await browser.evaluate('window.__loadCount')).toBe(1)

        await browser.locator('#mount').click()
        await expect(browser.locator('#loaded')).toHaveText('loaded', { timeout: 3000 })
        // The Pages Router renders a preloaded component synchronously. The App
        // Router uses `React.lazy`, which may briefly suspend even after the
        // module has loaded.
        if (pathname === '/pages-preload') {
          expect(await browser.evaluate('window.__sawFallback')).toBe(false)
        }
        expect(await browser.evaluate('window.__loadCount')).toBe(1)
      })

      test('rejects every call with the error of a single failed load', async ({ browser }) => {
        await openPage(browser, next, pathname)

        await browser.locator('#preload-failing').click()
        await expect(browser.locator('#error')).toHaveText('boom,boom', { timeout: 3000 })
        expect(await browser.evaluate('window.__failCount')).toBe(1)
      })

      test('rejects when the loader throws synchronously', async ({ browser }) => {
        await openPage(browser, next, pathname)

        await browser.locator('#preload-throws-sync').click()
        await expect(browser.locator('#sync-error')).toHaveText('sync boom', { timeout: 3000 })
      })

      test('preloads an ssr: false component on the client', async ({ browser }) => {
        await openPage(browser, next, pathname)

        await browser.locator('#preload-ssr-false').click()
        await browser.locator('#ssr-false-preloaded').waitFor({ timeout: 10_000 })
        await browser.locator('#mount-ssr-false').click()
        await expect(browser.locator('#ssr-false-loaded')).toHaveText('ssr false loaded', {
          timeout: 3000,
        })
      })

      test('keeps the state of a component that was not preloaded across parent re-renders', async ({
        browser,
      }) => {
        await openPage(browser, next, pathname)

        await browser.locator('#show-counter').click()
        await browser.locator('#counter').waitFor({ timeout: 10_000 })
        await browser.locator('#counter').click()
        await expect(browser.locator('#counter')).toHaveText('1', { timeout: 3000 })

        await browser.locator('#rerender').click()
        await expect(browser.locator('#rerender')).toHaveText('rerender 1', { timeout: 3000 })
        await expect(browser.locator('#counter')).toHaveText('1')
      })
    })
  }

  test('Pages Router: retry re-runs a loader that failed when preloaded', async ({ browser }) => {
    await openPage(browser, next, '/pages-preload')

    await browser.locator('#preload-retry').click()
    await expect(browser.locator('#retry-error')).toHaveText('first attempt fails', {
      timeout: 3000,
    })

    await browser.locator('#mount-retry').click()
    await browser.locator('#retry').waitFor({ timeout: 10_000 })
    await browser.locator('#retry').click()
    await expect(browser.locator('#retry-loaded')).toHaveText('retry loaded', { timeout: 3000 })
  })
})
