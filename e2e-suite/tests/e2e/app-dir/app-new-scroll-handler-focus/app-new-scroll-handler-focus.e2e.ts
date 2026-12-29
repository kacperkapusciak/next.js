// Ported from test/e2e/app-dir/app-new-scroll-handler-focus/app-new-scroll-handler-focus.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// Typing into an input that pushes `?q=` per keystroke should keep focus. On a
// dynamic page focus was lost after the first character; a static page is fine.
test.describe('app-new-scroll-handler-focus', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-new-scroll-handler-focus/app-new-scroll-handler-focus.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const activeTestId = (browser: Browser) =>
    browser.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? null)

  // Use the page keyboard, not locator.press() (which re-focuses and hides the
  // bug). If focus is lost, the second key never lands and the URL stays `q=a`.
  async function typeTwoKeysBothMustLand(browser: Browser, path: string, testId: string) {
    await openPage(browser, next, path)

    // Focus explicitly — autoFocus timing isn't reliable across bundlers.
    await browser.locator(`[data-testid="${testId}"]`).click()
    await expect.poll(() => activeTestId(browser), { timeout: 3000 }).toBe(testId)

    await browser.keyboard.down('a')
    await browser.keyboard.up('a')
    await expect(browser).toHaveURL(/q=a/, { timeout: 3000 })

    await browser.keyboard.down('b')
    await browser.keyboard.up('b')
    await expect(browser).toHaveURL(/q=ab/, { timeout: 3000 })
    await expect.poll(() => activeTestId(browser), { timeout: 3000 }).toBe(testId)
  }

  test('dynamic page: keeps focus across search-param keystrokes (all modes)', async ({
    browser,
  }) => {
    await typeTwoKeysBothMustLand(browser, '/', 'search-input')
  })

  // Static pages are immune; only assertable outside dev (dev renders dynamically).
  if (!isNextDev) {
    test('static page: unaffected by the new scroll handler (start/deploy only)', async ({
      browser,
    }) => {
      await typeTwoKeysBothMustLand(browser, '/static', 'static-search-input')
    })
  }

  // The navigation should still scroll to top while keeping focus.
  test('dynamic page: still scrolls to top on a search-param nav, focus preserved', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await browser.locator('[data-testid="search-input"]').click()
    await expect.poll(() => activeTestId(browser), { timeout: 3000 }).toBe('search-input')
    await browser.evaluate(() => {
      window.scrollTo(0, 800)
      return null
    })
    await expect
      .poll(() => browser.evaluate(() => window.scrollY), { timeout: 3000 })
      .toBeGreaterThan(400)

    await browser.keyboard.down('a')
    await browser.keyboard.up('a')
    await expect(browser).toHaveURL(/q=a/, { timeout: 3000 })

    await expect.poll(() => browser.evaluate(() => window.scrollY), { timeout: 3000 }).toBe(0)
    expect(await activeTestId(browser)).toBe('search-input')
  })

  // Focus is left alone, so a route+search change keeps focus on an input that
  // survives in a parent layout.
  test('route + search change keeps focus (all modes)', async ({ browser }) => {
    await openPage(browser, next, '/combo')

    await browser.locator('[data-testid="combo-input"]').click()
    await expect.poll(() => activeTestId(browser), { timeout: 3000 }).toBe('combo-input')

    await browser.keyboard.down('a')
    await browser.keyboard.up('a')
    await expect(browser).toHaveURL(/\/combo\/next\?q=a/, { timeout: 3000 })

    // The layout input survives the navigation and keeps focus.
    expect(
      await browser.evaluate(() => !!document.querySelector('[data-testid="combo-input"]'))
    ).toBe(true)
    expect(await activeTestId(browser)).toBe('combo-input')
  })
})
