// Ported from test/e2e/app-dir/router-disable-smooth-scroll/router-disable-smooth-scroll.optimized.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { element } from '../element.util.ts'

test.describe('router smooth scroll optimization', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/router-disable-smooth-scroll/router-disable-smooth-scroll.optimized.test.ts',
    setup: { files: fileRef('fixtures/optimized') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const getTopScroll = async (browser: Browser) =>
    await browser.evaluate('document.documentElement.scrollTop')

  const waitForScrollToComplete = async (browser: Browser, expectedY: number) => {
    await expect(async () => {
      const top = await getTopScroll(browser)
      expect(top).toBe(expectedY)
    }).toPass({ timeout: 3_000 })
  }

  const scrollTo = async (browser: Browser, y: number) => {
    await browser.evaluate(`window.scrollTo(0, ${y})`)
    // Add a small delay for scroll to complete
    await browser.evaluate('new Promise(resolve => setTimeout(resolve, 100))')
    await waitForScrollToComplete(browser, y)
  }

  test('should work with smooth scroll CSS and data attribute without warning', async ({
    browser,
  }) => {
    await openPage(browser, next, '/page1', { recordLogs: true })

    await scrollTo(browser, 1000)
    expect(await getTopScroll(browser)).toBe(1000)

    // Wait for page to be rendered
    await element(browser, '#to-page2', 10_000)

    // Click navigation and wait for new page to load
    await (await element(browser, '#to-page2')).click()

    // Wait for the new page to load completely
    await element(browser, 'h1', 10_000)
    await expect(async () => {
      const text = await (await element(browser, 'h1')).textContent()
      expect(text).toBe('Optimized Page 2')
    }).toPass({ timeout: 3_000 })

    await waitForScrollToComplete(browser, 0)

    // Assert no warning appears in optimized case
    await expect(async () => {
      const logs = await browserLogs(browser)
      expect(
        logs.some((log) =>
          log.message.includes('Detected `scroll-behavior: smooth` on the `<html>` element.')
        )
      ).toBe(false)
    }).toPass({ timeout: 3_000 })
  })
})

test.describe('router smooth scroll optimization (optimized early exit)', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/router-disable-smooth-scroll/router-disable-smooth-scroll.optimized.test.ts',
    setup: { files: fileRef('fixtures/optimized-no-data') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const getTopScroll = async (browser: Browser) =>
    await browser.evaluate('document.documentElement.scrollTop')

  const waitForScrollToComplete = async (browser: Browser, expectedY: number) => {
    await expect(async () => {
      const top = await getTopScroll(browser)
      expect(top).toBe(expectedY)
    }).toPass({ timeout: 3_000 })
  }

  const scrollTo = async (browser: Browser, y: number) => {
    await browser.evaluate(`window.scrollTo(0, ${y})`)
    // Add a small delay for scroll to complete
    await browser.evaluate('new Promise(resolve => setTimeout(resolve, 100))')
    await waitForScrollToComplete(browser, y)
  }

  test('should warn in dev when CSS smooth scroll detected but no data attribute', async ({
    browser,
  }) => {
    await openPage(browser, next, '/page1', { recordLogs: true })

    // Verify CSS smooth scrolling is present
    const scrollBehavior = await browser.evaluate(
      'getComputedStyle(document.documentElement).scrollBehavior'
    )
    expect(scrollBehavior).toBe('smooth')

    // Verify no data attribute
    const hasDataAttribute = await browser.evaluate(
      'document.documentElement.dataset.scrollBehavior === "smooth"'
    )
    expect(hasDataAttribute).toBe(false)

    await scrollTo(browser, 1000)
    expect(await getTopScroll(browser)).toBe(1000)

    // Wait for page to be rendered
    await element(browser, '#to-page2', 10_000)

    // Click navigation and wait for new page to load
    await (await element(browser, '#to-page2')).click()

    // Wait for the new page to load completely
    await element(browser, 'h1', 10_000)
    await expect(async () => {
      const text = await (await element(browser, 'h1')).textContent()
      expect(text).toBe('Optimized Page 2')
    }).toPass({ timeout: 3_000 })

    await waitForScrollToComplete(browser, 0)

    const shouldWarn = isNextDev
    await expect(async () => {
      const logs = await browserLogs(browser)
      expect(
        logs.some((log) =>
          log.message.includes('Detected `scroll-behavior: smooth` on the `<html>` element.')
        )
      ).toBe(shouldWarn)
    }).toPass({ timeout: 3_000 })
  })
})
