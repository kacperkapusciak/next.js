import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { NextApp } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'
import { assertNoConsoleErrors } from '../../e2e/app-dir/console-errors.util.ts'
import { element } from '../../e2e/app-dir/element.util.ts'

const getTopScroll = (browser: Browser) =>
  browser.evaluate(() => document.documentElement.scrollTop)

const getLeftScroll = (browser: Browser) =>
  browser.evaluate(() => document.documentElement.scrollLeft)

async function waitForScrollToComplete(browser: Browser, options: { x: number; y: number }) {
  await expect
    .poll(async () => ({ top: await getTopScroll(browser), left: await getLeftScroll(browser) }), {
      timeout: 3_000,
    })
    .toEqual({ top: options.y, left: options.x })
  await assertNoConsoleErrors(browser)
}

async function scrollTo(browser: Browser, options: { x: number; y: number }) {
  await browser.evaluate(`window.scrollTo(${options.x}, ${options.y})`)
  await waitForScrollToComplete(browser, options)
}

async function scrollLinkIntoView(browser: Browser, id: string) {
  // The initial layout may still be settling when the page hydrates.
  await expect(async () => {
    await browser.evaluate((linkId: string) => {
      document.getElementById(linkId)!.scrollIntoView()
      return null
    }, id)
    expect(await browser.evaluate<number>('window.scrollY')).toBeGreaterThan(0)
  }).toPass({ timeout: 3_000 })
}

export function registerScrollRegressions(next: NextApp, includeLoading = true) {
  test.describe('bugs', () => {
    test('Should scroll to the top of the layout when the first child is display none', async ({
      browser,
    }) => {
      await openPage(browser, next, '/', { recordLogs: true })
      await browser.evaluate('window.scrollTo(0, 500)')
      await (await element(browser, '#to-invisible-first-element')).click()
      await element(browser, '#content-that-is-visible', 10_000)
      await expect.poll(() => browser.evaluate('window.scrollY'), { timeout: 30_000 }).toBe(0)
    })

    test('Should scroll to the top of the layout when the first child is position fixed', async ({
      browser,
    }) => {
      await openPage(browser, next, '/', { recordLogs: true })
      await browser.evaluate('window.scrollTo(0, 500)')
      await (await element(browser, '#to-fixed-first-element')).click()
      await element(browser, '#content-that-is-visible', 10_000)
      await expect.poll(() => browser.evaluate('window.scrollY'), { timeout: 30_000 }).toBe(0)
    })

    test('Should scroll to the top of the layout when the first child is position sticky', async ({
      browser,
    }) => {
      await openPage(browser, next, '/', { recordLogs: true })
      await browser.evaluate('window.scrollTo(0, 500)')
      await (await element(browser, '#to-sticky-first-element')).click()
      await element(browser, '#content-that-is-visible', 10_000)
      await expect.poll(() => browser.evaluate('window.scrollY'), { timeout: 30_000 }).toBe(0)
    })

    test('Should apply scroll when loading.js is used', async ({ browser }) => {
      await openPage(browser, next, '/', { recordLogs: true })
      await browser.evaluate('window.scrollTo(0, 500)')
      await (await element(browser, '#to-loading-scroll')).click()
      await element(browser, '#loading-component', 10_000)
      await expect.poll(() => browser.evaluate('window.scrollY'), { timeout: 30_000 }).toBe(0)
      await element(browser, '#content-that-is-visible', 10_000)
      await expect.poll(() => browser.evaluate('window.scrollY'), { timeout: 30_000 }).toBe(0)
    })

    if (includeLoading) registerLoadingScrollTests(next)

    test('should not throw when refreshing a URL with a malformed hash', async ({ browser }) => {
      await openPage(browser, next, '/10/10000/100/1000/page1#100%', { recordLogs: true })
      await scrollTo(browser, { x: 0, y: 12000 })

      await browser.evaluate(`window.router.refresh()`)
      await waitForScrollToComplete(browser, { x: 0, y: 12000 })

      const pageErrors = (await browserLogs(browser)).filter((log) => log.source === 'error')
      expect(pageErrors).toEqual([])
    })

    test('should scroll to top when navigating to same page with different search params', async ({
      browser,
    }) => {
      await openPage(browser, next, '/loading-scroll?skipSleep=1', { recordLogs: true })

      await expect(async () => {
        // scroll to the links at the bottom of the page
        await browser.evaluate(`document.getElementById("pages").scrollIntoView()`)

        // grab the current scroll position
        const scrollY = await browser.evaluate(`window.scrollY`)

        // sanity check: we should not be scrolled to the top
        expect(scrollY).not.toBe(0)
      }).toPass({ timeout: 3_000 })

      // click a link
      await (await element(browser, "a[href='?page=2&skipSleep=1']")).click()

      // assert the new page id has been committed
      await expect(await element(browser, '#current-page')).toHaveText('2')

      await expect(async () => {
        // we should have scrolled to the top
        expect(await browser.evaluate(`window.scrollY`)).toBe(0)
      }).toPass({ timeout: 3_000 })
    })
  })

  test('should scroll to top even if React hoists children', async ({ browser }) => {
    await openPage(browser, next, '/', { recordLogs: true })

    // scroll to bottom
    await browser.evaluate(
      `window.scrollTo(0, ${await browser.evaluate('document.documentElement.scrollHeight')})`
    )
    // Just need to scroll by something
    expect(await getTopScroll(browser)).toBeGreaterThan(0)

    await (await element(browser, '[href="/hoisted"]')).click()
    expect(await browser.evaluate<number>('document.documentElement.scrollHeight')).toBeGreaterThan(
      0
    )
    await waitForScrollToComplete(browser, { x: 0, y: 0 })
  })
}

export function registerLoadingScrollTests(next: NextApp) {
  test('should scroll to the loading fallback when the loading boundary is above the new segment', async ({
    browser,
  }) => {
    await openPage(browser, next, '/loading-above-segment', { recordLogs: true })
    await scrollLinkIntoView(browser, 'to-slow')

    await (await element(browser, '#to-slow')).click()
    await element(browser, '#loading-above-segment-fallback', 10_000)
    await expect(async () => {
      // The page is still loading, so this scroll came from the fallback.
      expect(await browser.evaluate('document.getElementById("slow-page") === null')).toBe(true)
      expect(await browser.evaluate('window.scrollY')).toBe(0)
    }).toPass({ timeout: 3_000 })

    // Scrolling while the fallback is shown should not be overwritten when
    // the page finishes loading (the scroll ref was already consumed).
    await browser.evaluate('window.scrollTo(0, 500)')
    expect(await browser.evaluate('window.scrollY')).toBe(500)

    await element(browser, '#slow-page', 10_000)
    expect(await browser.evaluate('window.scrollY')).toBe(500)
  })

  test('should scroll to the loading fallback, then to the hash target once it mounts', async ({
    browser,
  }) => {
    await openPage(browser, next, '/loading-above-segment', { recordLogs: true })
    await scrollLinkIntoView(browser, 'to-slow-hash')

    await (await element(browser, '#to-slow-hash')).click()
    await element(browser, '#loading-above-segment-fallback', 10_000)
    await expect(async () => {
      // The page is still loading, so this scroll came from the fallback.
      expect(await browser.evaluate('document.getElementById("hash-target") === null')).toBe(true)
      expect(await browser.evaluate('window.scrollY')).toBe(0)
    }).toPass({ timeout: 3_000 })

    await element(browser, '#hash-target', 10_000)
    await expect(async () => {
      expect(
        await browser.evaluate(
          'Math.round(document.getElementById("hash-target").getBoundingClientRect().top)'
        )
      ).toBe(0)
    }).toPass({ timeout: 3_000 })
  })

  test('should not leak a pending hash into a subsequent navigation without a hash', async ({
    browser,
  }) => {
    await openPage(browser, next, '/loading-above-segment', { recordLogs: true })
    await scrollLinkIntoView(browser, 'to-slow-hash')

    await (await element(browser, '#to-slow-hash')).click()
    await element(browser, '#loading-above-segment-fallback', 10_000)
    await expect(async () => {
      expect(await browser.evaluate('document.getElementById("hash-target") === null')).toBe(true)
      expect(await browser.evaluate('window.scrollY')).toBe(0)
    }).toPass({ timeout: 3_000 })

    // Before /slow resolves, scroll down on the loading fallback and
    // navigate away to a URL without a hash. The pending hash must not
    // leak into the new navigation and suppress its scroll-to-top.
    await browser.evaluate(
      `document.getElementById("cancel-to-loading-above-segment").scrollIntoView()`
    )
    expect(await browser.evaluate<number>('window.scrollY')).toBeGreaterThan(0)

    await (await element(browser, '#cancel-to-loading-above-segment')).click()
    await element(browser, '#to-slow', 10_000)
    await expect(async () => {
      expect(await browser.evaluate('window.scrollY')).toBe(0)
    }).toPass({ timeout: 3_000 })
  })

  test('should not scroll when navigating away with scroll={false} during a pending hash', async ({
    browser,
  }) => {
    await openPage(browser, next, '/loading-above-segment', { recordLogs: true })
    await scrollLinkIntoView(browser, 'to-slow-hash')

    await (await element(browser, '#to-slow-hash')).click()
    await element(browser, '#loading-above-segment-fallback', 10_000)
    await expect(async () => {
      expect(await browser.evaluate('document.getElementById("hash-target") === null')).toBe(true)
      expect(await browser.evaluate('window.scrollY')).toBe(0)
    }).toPass({ timeout: 3_000 })

    await browser.evaluate(`document.getElementById("cancel-no-scroll").scrollIntoView()`)
    const scrollYBeforeClick = await browser.evaluate<number>('window.scrollY')
    expect(scrollYBeforeClick).toBeGreaterThan(0)

    await (await element(browser, '#cancel-no-scroll')).click()
    await element(browser, '#to-slow', 10_000)
    expect(await browser.evaluate<number>('window.scrollY')).toBeGreaterThan(
      scrollYBeforeClick - 100
    )
  })

  test('should scroll to the loading fallback when a path param changes and the loading boundary is above it', async ({
    browser,
  }) => {
    await openPage(browser, next, '/loading-above-segment/dynamic/1', { recordLogs: true })
    await scrollLinkIntoView(browser, 'to-dynamic-2')

    await (await element(browser, '#to-dynamic-2')).click()
    await element(browser, '#loading-above-dynamic-fallback', 10_000)
    await expect(async () => {
      // The page is still loading, so this scroll came from the fallback.
      expect(await browser.evaluate('document.getElementById("dynamic-page-2") === null')).toBe(
        true
      )
      expect(await browser.evaluate('window.scrollY')).toBe(0)
    }).toPass({ timeout: 3_000 })

    await element(browser, '#dynamic-page-2', 10_000)
    expect(await browser.evaluate('window.scrollY')).toBe(0)
  })

  test('should ignore hidden outgoing elements with the same id when scrolling to a pending hash', async ({
    browser,
  }) => {
    await openPage(browser, next, '/loading-above-segment/dynamic/1', { recordLogs: true })
    await scrollLinkIntoView(browser, 'to-dynamic-2-hash')

    await (await element(browser, '#to-dynamic-2-hash')).click()
    await element(browser, '#loading-above-dynamic-fallback', 10_000)
    await expect(async () => {
      // Under Cache Components, /dynamic/1 stays in the DOM inside a hidden
      // <Activity> with its own #dynamic-hash-target. The ancestor handler
      // must ignore the hidden node, scroll the fallback into view, and keep
      // the hash pending for /dynamic/2.
      expect(await browser.evaluate('document.getElementById("dynamic-page-2") === null')).toBe(
        true
      )
      expect(await browser.evaluate('window.scrollY')).toBe(0)
    }).toPass({ timeout: 3_000 })

    await element(browser, '#dynamic-page-2', 10_000)
    await expect(async () => {
      const result = await browser.evaluate(`(() => {
          const matches = Array.from(document.querySelectorAll('#dynamic-hash-target'))
          const visible = matches.find((el) => el.checkVisibility())
          return visible
            ? { text: visible.textContent, top: Math.round(visible.getBoundingClientRect().top) }
            : null
        })()`)
      expect(result).toEqual({ text: 'Dynamic hash target 2', top: 0 })
    }).toPass({ timeout: 3_000 })
  })
}
