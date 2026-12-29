// Ported from test/e2e/app-dir/autoscroll-with-css-modules/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('router autoscrolling on navigation with css modules', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/autoscroll-with-css-modules/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const getTopScroll = (browser: Browser) =>
    browser.evaluate(() => document.documentElement.scrollTop)

  const getLeftScroll = (browser: Browser) =>
    browser.evaluate(() => document.documentElement.scrollLeft)

  const waitForScrollToComplete = async (
    browser: Browser,
    options: { x: number; y: number }
  ) => {
    await expect
      .poll(
        async () => ({
          top: await getTopScroll(browser),
          left: await getLeftScroll(browser),
        }),
        { timeout: 3000 }
      )
      .toEqual({ top: options.y, left: options.x })
  }

  const scrollTo = async (browser: Browser, options: { x: number; y: number }) => {
    await browser.evaluate(`window.scrollTo(${options.x}, ${options.y})`)
    await waitForScrollToComplete(browser, options)
  }

  test.describe('vertical scroll when page imports css modules', () => {
    test('should scroll to top of document when navigating between to pages without layout when', async ({
      browser,
    }) => {
      await openPage(browser, next, '/1')
      // The page repeats the same ids 100 times.
      await browser.locator('#lower').first().waitFor()

      await scrollTo(browser, { x: 0, y: 1000 })
      expect(await getTopScroll(browser)).toBe(1000)

      await browser.locator('#lower').first().click()
      await waitForScrollToComplete(browser, { x: 0, y: 0 })
    })

    test('should scroll when clicking in JS', async ({ browser }) => {
      await openPage(browser, next, '/1')
      await browser.locator('#lower').first().waitFor()

      await scrollTo(browser, { x: 0, y: 1000 })
      expect(await getTopScroll(browser)).toBe(1000)

      await browser.evaluate(() => {
        document.getElementById('lower')!.click()
        return null
      })
      await waitForScrollToComplete(browser, { x: 0, y: 0 })
    })
  })
})
