// Ported from test/development/app-dir/instant-navs-devtools/instant-navs-devtools-history.test.ts
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// The helpers below are ported from
// test/development/app-dir/instant-navs-devtools/instant-navs-devtools.util.ts

const TARGET_PAGE = '/target-page/my-post?search=foo'

// Run all the necessary CSS transitions and click-outside event handler
// adjustment due to cascading update: MENU_DURATION_MS + some flakiness buffer.
const waitForPanelRouterTransition = () => setTimeout(200 + 50)

const waitForInstantModeCookie = (browser: Browser) =>
  expect
    .poll(() => browser.evaluate(() => document.cookie), { timeout: 3_000 })
    .toMatch(/next-instant-navigation-testing=[^;]+/)

const clearInstantModeCookie = (browser: Browser) =>
  browser.evaluate(() => {
    document.cookie = 'next-instant-navigation-testing=; path=/; max-age=0'
    return null
  })

async function clickStartCapturing(browser: Browser) {
  await browser.locator('#instant-nav-pause-toggle').click()
  await waitForInstantModeCookie(browser)
}

const clickLink = (browser: Browser, href: string) =>
  browser.evaluate((selector: string) => {
    document.querySelector<HTMLAnchorElement>(selector)!.click()
    return null
  }, `[href="${href}"]`)

async function getInstantNavPanel(browser: Browser) {
  const panel = browser.locator('.instant-nav-panel').first()
  await panel.waitFor({ timeout: 5_000 })
  return panel
}

const waitForHomeTitle = (browser: Browser) =>
  browser.locator('[data-testid="home-title"]').first().waitFor({ timeout: 10_000 })

const waitForAppHydration = (browser: Browser) =>
  browser
    .locator('[data-testid="app-hydration-marker"][data-hydrated="true"]')
    .first()
    .waitFor({ timeout: 10_000 })

async function openInstantNavPanel(browser: Browser) {
  const devToolsIndicator = browser.locator(
    'nextjs-portal [data-nextjs-dev-tools-button]:visible'
  )
  await devToolsIndicator.waitFor({ timeout: 5_000 })
  await devToolsIndicator.click()
  await waitForPanelRouterTransition()
  await browser.locator('[data-instant-nav]').first().click()

  await getInstantNavPanel(browser)
  await waitForPanelRouterTransition()
}

async function expectInstantNavPanelText(browser: Browser, ...expectedText: string[]) {
  const panel = await getInstantNavPanel(browser)
  await expect(async () => {
    const text = await panel.textContent()
    for (const expected of expectedText) {
      expect(text).toContain(expected)
    }
  }).toPass({ timeout: 3_000 })
}

const expectPendingPanel = (browser: Browser) =>
  expectInstantNavPanelText(
    browser,
    'Waiting for navigation',
    'Click any link or refresh the page to inspect the shell.',
    'Pause on navigations'
  )

const expectMpaPanel = (browser: Browser) =>
  expectInstantNavPanelText(
    browser,
    'Debugger paused',
    'Resume',
    'Loading shell',
    "You're viewing the shell for this page's initial load.",
    'TARGET'
  )

const expectSpaPanel = (browser: Browser) =>
  expectInstantNavPanelText(
    browser,
    'Debugger paused',
    'Resume',
    'Loading shell',
    "You're viewing the shell for the current navigation.",
    'SOURCE',
    'TARGET'
  )

// With App Shell prefetching (the default), a captured SPA navigation shows
// the same instant shell as an MPA page load: the static skeletons, with
// runtime params and dynamic data held behind their Suspense boundaries
// until the lock releases. (They are not baked into the prefetched shell.)
async function expectTargetPageShell(browser: Browser) {
  for (const testId of ['dynamic-skeleton', 'param-skeleton', 'search-param-skeleton']) {
    await browser.locator(`[data-testid="${testId}"]`).waitFor({ timeout: 60_000 })
  }
  for (const testId of ['dynamic-content', 'param-value', 'search-param-value']) {
    expect(await browser.locator(`[data-testid="${testId}"]`).count()).toBe(0)
  }
}

const expectTargetPageRendered = (browser: Browser) =>
  browser.locator('[data-testid="dynamic-content"]').waitFor({ timeout: 30_000 })

const expectPathname = (browser: Browser, pathname: string) =>
  expect
    .poll(async () => new URL(await browser.url()).pathname, { timeout: 3_000 })
    .toBe(pathname)

async function expectPostLoadingAt(pathname: string, browser: Browser) {
  await expectPathname(browser, pathname)
  await browser.locator('[data-testid="post-loading"]').first().waitFor({ timeout: 60_000 })
}

test.describe('instant-nav-panel', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/instant-navs-devtools/instant-navs-devtools-history.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function openHomeWithTargetPageWarmup(browser: Browser) {
    await Promise.all([
      openPage(browser, next, '/'),
      next.isNextDev && !next.isTurbopack
        ? // warmup target page compilation before clicking Start, to avoid extra flakiness.
          fetch(next.url + TARGET_PAGE)
            .then((res) => res.text())
            .catch(() => {})
        : null,
    ])
    await clearInstantModeCookie(browser)
    await waitForHomeTitle(browser)
    await waitForAppHydration(browser)
  }

  async function expectPostRenderedAt(pathname: string, browser: Browser) {
    await expectPathname(browser, pathname)
    const post = browser.locator('[data-testid="post"]').first()
    await expect(post).toHaveText(`Post ${pathname.split('/').pop()}`, { timeout: 5_000 })
    await expect(post).toBeVisible()
  }

  const expectTargetPageUrl = (browser: Browser) =>
    expect.poll(() => browser.url(), { timeout: 10_000 }).toContain('/target-page/my-post')

  test.describe('transitions between capture types', () => {
    test('should keep the panel in MPA state after capture -> reload and then update to SPA state after client navigation', async ({
      browser,
    }) => {
      await openHomeWithTargetPageWarmup(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await browser.reload()
      await waitForHomeTitle(browser)
      await waitForAppHydration(browser)
      await getInstantNavPanel(browser)
      await expectMpaPanel(browser)

      await clickLink(browser, TARGET_PAGE)
      await expectSpaPanel(browser)
      await expectTargetPageShell(browser)
    })

    test('should avoid showing stale SPA state when reloading from a captured SPA state into captured MPA state', async ({
      browser,
    }) => {
      await openHomeWithTargetPageWarmup(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await clickLink(browser, TARGET_PAGE)
      await expectSpaPanel(browser)

      // The SPA capture (cookie -> spa) is recorded as soon as the prefetch
      // resolves, which can be before the navigation commits the new URL. Wait
      // for the URL to actually change to the target route before reloading,
      // otherwise the reload hits the previous page (home) and we capture an
      // MPA load of the wrong route.
      await expectTargetPageUrl(browser)

      await browser.reload()
      const panel = await getInstantNavPanel(browser)

      const initialPanelText = await panel.textContent()
      expect(initialPanelText).toContain('Page load')
      expect(initialPanelText).not.toContain('Client nav')

      await expectMpaPanel(browser)
      await expectTargetPageShell(browser)
    })
  })

  test.describe('history traversals', () => {
    test('re-arms the capture when navigating back from a captured SPA navigation', async ({
      browser,
    }) => {
      await openHomeWithTargetPageWarmup(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await clickLink(browser, TARGET_PAGE)
      await expectSpaPanel(browser)
      await expectTargetPageShell(browser)

      // The SPA capture is recorded as soon as the prefetch resolves, which
      // can be before the navigation commits the new URL. Wait for the URL to
      // change before traversing so back() returns to home.
      await expectTargetPageUrl(browser)

      await browser.back()

      // The traversal restores home with its real content.
      await waitForHomeTitle(browser)
      await expect
        .poll(() => browser.url(), { timeout: 3_000 })
        .not.toContain('/target-page')

      // The capture no longer corresponds to what's on screen, so the panel
      // returns to awaiting the next navigation, with the cookie still set.
      await expectPendingPanel(browser)
      await waitForInstantModeCookie(browser)

      // The next navigation is captured again. (The revisited route renders
      // from the navigation cache rather than showing the shell — same as a
      // recapture after Resume.)
      await clickLink(browser, TARGET_PAGE)
      await expectSpaPanel(browser)
    })

    test('shows real content on forward after back while awaiting navigation', async ({
      browser,
    }) => {
      await openHomeWithTargetPageWarmup(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await clickLink(browser, TARGET_PAGE)
      await expectSpaPanel(browser)
      await expectTargetPageShell(browser)
      await expectTargetPageUrl(browser)

      await browser.back()
      await waitForHomeTitle(browser)
      await expectPendingPanel(browser)

      // The re-arm released the captured scope, so the target page's dynamic
      // data finished streaming in. Forward restores it with real content and
      // does not start a new capture.
      await browser.forward()
      await expectTargetPageRendered(browser)
      await expectPendingPanel(browser)
    })

    test('returns the panel to pending when navigating back after repeated captured navigations', async ({
      browser,
    }) => {
      await openPage(browser, next, '/post/1')
      await clearInstantModeCookie(browser)
      await browser.locator('[data-testid="post"]').first().waitFor({ timeout: 10_000 })
      await waitForAppHydration(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await expectPendingPanel(browser)

      // Two captured navigations in a row. The second navigation takes over
      // the capture, releasing the first navigation's withheld data.
      await clickLink(browser, '/post/2')
      await expectSpaPanel(browser)
      await expectPostLoadingAt('/post/2', browser)

      await clickLink(browser, '/post/1')
      await expectPostLoadingAt('/post/1', browser)

      // Traversals are not captured, so going back resets the panel to
      // awaiting the next navigation, with the cookie still set. The revisited
      // page shows real content — its data was released when the second
      // navigation took over the capture.
      await browser.back()
      await expectPostRenderedAt('/post/2', browser)
      await expectPendingPanel(browser)
      await waitForInstantModeCookie(browser)

      // The traversal also released the current capture's withheld data, so
      // forward restores real content too and does not start a new capture.
      await browser.forward()
      await expectPostRenderedAt('/post/1', browser)
      await expectPendingPanel(browser)
    })

    test('captures a page load when reloading after back', async ({ browser }) => {
      await openHomeWithTargetPageWarmup(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await clickLink(browser, TARGET_PAGE)
      await expectSpaPanel(browser)
      await expectTargetPageUrl(browser)

      await browser.back()
      await waitForHomeTitle(browser)
      await expectPendingPanel(browser)

      await browser.reload()
      await getInstantNavPanel(browser)
      await expectMpaPanel(browser)
    })
  })
})
