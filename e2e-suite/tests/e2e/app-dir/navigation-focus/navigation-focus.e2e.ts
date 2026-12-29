// Ported from test/e2e/app-dir/navigation-focus/navigation-focus.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const focusedHref = (browser: Browser) =>
  browser.evaluate(() => document.activeElement!.getAttribute('href'))

test.describe('navigation-focus', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/navigation-focus/navigation-focus.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('navigation to an interactive segment', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('a[href="/interactive-segment"]').click()

    // Good debug info is a moving target. Use traces to find out
    // what was focused if this fails
    await expect
      .poll(() => focusedHref(browser), { timeout: 3000 })
      .toBe('/interactive-segment')
  })

  test('navigation to a scrollable segment', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('a[href="/scrollable-segment"]').click()

    await expect
      .poll(() => focusedHref(browser), { timeout: 3000 })
      .toBe('/scrollable-segment')
  })

  test('navigation to a segment with a focusable descendant', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('a[href="/segment-with-focusable-descendant"]').click()

    // Focus stays on the original link in both handlers.
    await expect
      .poll(() => focusedHref(browser), { timeout: 3000 })
      .toBe('/segment-with-focusable-descendant')
  })

  test('navigation to a fragment within a page', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('a[href="/uri-fragments#section-2"]').click()

    // Focus stays on the anchor unlike native behavior.
    await expect
      .poll(() => focusedHref(browser), { timeout: 3000 })
      .toEqual('/uri-fragments#section-2')
    // Fragment URI not targetted unlike native behavior
    expect(await browser.locator(':target').isVisible()).toEqual(false)
  })

  test('navigation within a page to fragments', async ({ browser }) => {
    await openPage(browser, next, '/uri-fragments')
    await browser.locator('a[href="#section-1"]').click()

    // Focus stays on the anchor unlike native behavior.
    await expect.poll(() => focusedHref(browser), { timeout: 3000 }).toEqual('#section-1')
    // Fragment URI not targetted unlike native behavior
    expect(await browser.locator(':target').isVisible()).toEqual(false)
  })
})
