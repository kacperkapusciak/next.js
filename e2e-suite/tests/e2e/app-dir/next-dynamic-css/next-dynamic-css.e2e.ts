// Ported from test/e2e/app-dir/next-dynamic-css/next-dynamic-css.test.ts
// Sandbox: webpack
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { computedCss } from '../../../../support/page.ts'

/** `waitForElementByCss(selector).text()`, compared. */
async function expectText(browser: Browser, selector: string, text: string) {
  await browser.locator(selector).waitFor({ timeout: 10_000 })
  await expect(browser.locator(selector)).toHaveText(text)
}

test.describe('next-dynamic-css', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/next-dynamic-css/next-dynamic-css.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should have correct order of styles between global and css modules', async ({
    browser,
  }) => {
    await openPage(browser, next, '/page')
    await expectText(browser, '#server', 'Hello Server')

    expect(await computedCss(browser, '#server', 'background-color')).toBe('rgb(0, 128, 0)')
    expect(await computedCss(browser, '#server', 'color')).toBe('rgb(0, 0, 0)')
  })

  if (isNextDev) {
    // TODO Fix order of styling in development
    test.todo(
      'should have correct order of styles on client component that is sharing styles with next/dynamic (TODO)'
    )
  } else {
    test('should have correct order of styles on client component that is sharing styles with next/dynamic', async ({
      browser,
    }) => {
      await openPage(browser, next, '/page')
      await expectText(browser, '#inner2', 'Hello Inner 2')

      expect(await computedCss(browser, '#inner2', 'background-color')).toBe('rgb(0, 128, 0)')
      expect(await computedCss(browser, '#inner2', 'color')).toBe('rgb(0, 0, 0)')
    })
  }

  test('should have correct order of styles on next/dynamic loaded component', async ({
    browser,
  }) => {
    await openPage(browser, next, '/page')
    await expectText(browser, '#component', 'Hello Component')

    expect(await computedCss(browser, '#component', 'background-color')).toBe('rgb(0, 128, 0)')
    expect(await computedCss(browser, '#component', 'color')).toBe('rgb(0, 0, 0)')
  })

  // Webpack-only: Turbopack doesn't load chunk CSS through the app router's
  // runtime stylesheet list. Dev has the ordering TODO above.
  if (!isNextDev && !isTurbopack) {
    test('should have correct order of styles when next/dynamic CSS is registered before the first commit', async ({
      browser,
    }) => {
      // Hold the page's client chunk until the next/dynamic chunk has loaded.
      // The dynamic component's CSS is then always registered before the app
      // router's first commit, a timing that otherwise only happens under load.
      let releasePageChunk!: () => void
      const dynamicChunkLoaded = new Promise<void>((resolve) => {
        releasePageChunk = resolve
      })
      await openPage(browser, next, '/page', {
        async beforePageLoad(page) {
          page.on('requestfinished', (request) => {
            if (request.url().includes('/_next/static/chunks/next-dynamic-css-component.')) {
              releasePageChunk()
            }
          })
          await page.route(
            /\/_next\/static\/chunks\/app\/page\/page-[^/]*\.js/,
            async (route) => {
              await dynamicChunkLoaded
              await route.continue()
            }
          )
        },
      })
      await expectText(browser, '#component', 'Hello Component')

      await browser.locator('#inner2').waitFor({ timeout: 5_000 })
      expect(await computedCss(browser, '#inner2', 'color')).toBe('rgb(0, 0, 0)')
      expect(await computedCss(browser, '#component', 'background-color')).toBe('rgb(0, 128, 0)')
    })
  }

  test('should have correct order of global styles between layout and pages', async ({
    browser,
  }) => {
    await openPage(browser, next, '/page')
    await expectText(browser, '#global', 'Hello Global')

    expect(await computedCss(browser, '#global', 'background-color')).toBe('rgba(0, 0, 0, 0)')
    expect(await computedCss(browser, '#global', 'color')).toBe('rgb(0, 0, 0)')
    expect(await computedCss(browser, 'body', 'background-color')).toBe('rgb(255, 255, 255)')
  })
})
