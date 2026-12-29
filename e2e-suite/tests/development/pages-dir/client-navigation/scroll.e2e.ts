// Ported from test/development/pages-dir/client-navigation/scroll.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// Ported from test/development/pages-dir/client-navigation/scroll-position.util.ts
async function expectScrolledTo(browser: Browser, selector: string) {
  await expect(async () => {
    const { expected, actual } = await browser.evaluate((selector: string) => {
      const el = document.querySelector(selector)!
      // Scrolling to an anchor near the bottom of the page is clamped to the
      // maximum scroll position.
      const expected = Math.min(
        el.getBoundingClientRect().top + window.pageYOffset,
        document.documentElement.scrollHeight - window.innerHeight
      )
      return { expected, actual: window.pageYOffset }
    }, selector)
    expect(expected).toBeGreaterThan(0)
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1)
  }).toPass({ timeout: 3_000 })
}

const readSnappedScrollPosition = (browser: Browser) =>
  browser.evaluate(() => document.getElementById('scroll-pos-y')!.innerText)

test.describe('Client navigation scroll', () => {
  const next = createNextApp({
    source: 'test/development/pages-dir/client-navigation/scroll.test.ts',
    setup: {
      files: fileRef('fixture'),
      env: {
        TEST_STRICT_NEXT_HEAD: String(true),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('resets scroll at the correct time', () => {
    test('should reset scroll before the new page runs its lifecycles (<Link />)', async ({
      browser,
    }) => {
      await openPage(browser, next, '/nav/long-page-to-snap-scroll')

      // Scrolls to item 400 on the page
      await browser.locator('#long-page-to-snap-scroll').waitFor()
      await browser.locator('#scroll-to-item-400').click()

      await expectScrolledTo(browser, '#item-400')

      // Go to snap scroll page
      await browser.locator('#goto-snap-scroll-position').click()
      await browser.locator('#scroll-pos-y').waitFor()

      expect(await readSnappedScrollPosition(browser)).toBe('0')
    })

    test('should reset scroll before the new page runs its lifecycles (Router#push)', async ({
      browser,
    }) => {
      await openPage(browser, next, '/nav/long-page-to-snap-scroll')

      // Scrolls to item 400 on the page
      await browser.locator('#long-page-to-snap-scroll').waitFor()
      await browser.locator('#scroll-to-item-400').click()

      await expectScrolledTo(browser, '#item-400')

      // Go to snap scroll page
      await browser.locator('#goto-snap-scroll-position-imperative').click()
      await browser.locator('#scroll-pos-y').waitFor()

      expect(await readSnappedScrollPosition(browser)).toBe('0')
    })

    test('should intentionally not reset scroll before the new page runs its lifecycles (Router#push)', async ({
      browser,
    }) => {
      await openPage(browser, next, '/nav/long-page-to-snap-scroll')

      // Scrolls to item 400 on the page
      await browser.locator('#long-page-to-snap-scroll').waitFor()
      await browser.locator('#scroll-to-item-400').click()

      await expectScrolledTo(browser, '#item-400')
      const scrollPosition = await browser.evaluate(() => window.pageYOffset)

      // Go to snap scroll page
      await browser.locator('#goto-snap-scroll-position-imperative-noscroll').click()
      await browser.locator('#scroll-pos-y').waitFor()

      const snappedScrollPosition = await readSnappedScrollPosition(browser)
      expect(snappedScrollPosition).not.toBe('0')
      expect(Number(snappedScrollPosition)).toBeGreaterThanOrEqual(scrollPosition)
    })
  })

  test('should scroll to top when the scroll option is set to true', async ({ browser }) => {
    await openPage(browser, next, '/nav/shallow-routing')
    await browser.evaluate(() => {
      document.querySelector('#increaseWithScroll')!.scrollIntoView()
      return null
    })
    const scrollPosition = await browser.evaluate(() => window.pageYOffset)

    expect(scrollPosition).toBeGreaterThan(3000)

    await browser.locator('#increaseWithScroll').click()
    await expect
      .poll(() => browser.evaluate(() => window.pageYOffset), { timeout: 30_000 })
      .toBe(0)
  })
})
