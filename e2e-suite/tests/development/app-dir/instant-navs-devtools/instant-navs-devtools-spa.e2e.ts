// Ported from test/development/app-dir/instant-navs-devtools/instant-navs-devtools-spa.test.ts
import { setTimeout as waitFor } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const targetPage = '/target-page/my-post?search=foo'

// `locator.waitFor()` had the old wrapper's 60 s default timeout.
const waitForTimeout = 60_000

// Ported from instant-navs-devtools.util.ts
async function waitForPanelRouterTransition() {
  // Run all the necessary CSS transitions
  // and click-outside event handler adjustment due to cascading update.
  // MENU_DURATION_MS + some flakiness buffer
  await waitFor(200 + 50)
}

async function waitForInstantModeCookie(browser: Browser) {
  await expect
    .poll(() => browser.evaluate(() => document.cookie), { timeout: 3000 })
    .toMatch(/next-instant-navigation-testing=[^;]+/)
}

async function clearInstantModeCookie(browser: Browser) {
  await browser.evaluate(() => {
    document.cookie = 'next-instant-navigation-testing=; path=/; max-age=0'
    return null
  })
}

async function clickStartCapturing(browser: Browser) {
  await browser.locator('#instant-nav-pause-toggle').click()
  await waitForInstantModeCookie(browser)
}

async function clickLink(browser: Browser, href: string) {
  await browser.evaluate((selector: string) => {
    document.querySelector<HTMLAnchorElement>(selector)!.click()
    return null
  }, `[href="${href}"]`)
}

async function waitForAppHydration(browser: Browser) {
  await browser
    .locator('[data-testid="app-hydration-marker"][data-hydrated="true"]')
    .first()
    .waitFor({ timeout: 10_000 })
}

async function openInstantNavPanel(browser: Browser) {
  const devToolsIndicator = browser.locator('nextjs-portal [data-nextjs-dev-tools-button]:visible')
  await devToolsIndicator.waitFor({ timeout: 5000 })
  await devToolsIndicator.click()
  await waitForPanelRouterTransition()
  await browser.locator('[data-instant-nav]').first().click()

  await browser.locator('.instant-nav-panel').first().waitFor({ timeout: 5000 })
  await waitForPanelRouterTransition()
}

async function expectInstantNavPanelText(browser: Browser, ...expectedText: string[]) {
  await expect(async () => {
    const text = await browser.locator('.instant-nav-panel').first().textContent()
    for (const expected of expectedText) {
      expect(text).toContain(expected)
    }
  }).toPass({ timeout: 3000 })
}

async function expectPendingPanel(browser: Browser) {
  await expectInstantNavPanelText(
    browser,
    'Waiting for navigation',
    'Click any link or refresh the page to inspect the shell.',
    'Pause on navigations'
  )
}

async function expectSpaPanel(browser: Browser) {
  await expectInstantNavPanelText(
    browser,
    'Debugger paused',
    'Resume',
    'Loading shell',
    "You're viewing the shell for the current navigation.",
    'SOURCE',
    'TARGET'
  )
}

async function expectTargetPageSpaShell(browser: Browser) {
  // With App Shell prefetching (the default), a captured SPA navigation shows
  // the same instant shell as an MPA page load: the static skeletons, with
  // runtime params and dynamic data held behind their Suspense boundaries
  // until the lock releases. (They are not baked into the prefetched shell.)
  await browser
    .locator('[data-testid="dynamic-skeleton"]')
    .waitFor({ state: 'visible', timeout: waitForTimeout })
  await browser
    .locator('[data-testid="param-skeleton"]')
    .waitFor({ state: 'visible', timeout: waitForTimeout })
  await browser
    .locator('[data-testid="search-param-skeleton"]')
    .waitFor({ state: 'visible', timeout: waitForTimeout })
  expect(await browser.locator('[data-testid="dynamic-content"]').count()).toBe(0)
  expect(await browser.locator('[data-testid="param-value"]').count()).toBe(0)
  expect(await browser.locator('[data-testid="search-param-value"]').count()).toBe(0)
}

async function expectPostLoadingAt(pathname: string, browser: Browser) {
  await expect
    .poll(async () => new URL(await browser.url()).pathname, {
      timeout: 3000,
      intervals: [100],
    })
    .toBe(pathname)

  await browser
    .locator('[data-testid="post-loading"]')
    .first()
    .waitFor({ state: 'visible', timeout: waitForTimeout })
}

async function disableCookieStoreSet(browser: Browser) {
  await browser.evaluate(() => {
    if (typeof cookieStore !== 'undefined') {
      const prototype = Object.getPrototypeOf(cookieStore) as {
        set: typeof cookieStore.set
      }
      prototype.set = async () => undefined
    }
    return null
  })
}

test.describe('instant-nav-panel', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/instant-navs-devtools/instant-navs-devtools-spa.test.ts',
  })
  const renderTargetPage = async () => {
    await (await fetch(next.url + targetPage)).text()
  }
  test.beforeAll(async () => {
    await next.start()
    if (next.isNextDev && next.isTurbopack) {
      // Finish the target's first compilation before a browser begins a capture.
      await renderTargetPage()
    }
  })
  test.afterAll(() => next.stop())

  async function openHomeWithTargetPageWarmup(browser: Browser) {
    await Promise.all([
      openPage(browser, next, '/'),
      next.isNextDev && !next.isTurbopack
        ? // warmup target page compilation before clicking Start, to avoid extra flakiness.
          renderTargetPage().catch(() => {})
        : null,
    ])
    await clearInstantModeCookie(browser)
    await browser.locator('[data-testid="home-title"]').waitFor({ timeout: 10_000 })
    await waitForAppHydration(browser)
  }

  test.describe('SPA captures', () => {
    test('should show client nav state after clicking Start and navigating', async ({
      browser,
    }) => {
      await openHomeWithTargetPageWarmup(browser)

      await openInstantNavPanel(browser)

      // Click Start to enter the awaiting navigation state
      await clickStartCapturing(browser)

      // Cookie should now be set
      await waitForInstantModeCookie(browser)

      // Panel should show the awaiting navigation state
      await expectPendingPanel(browser)

      // Navigate to target page via SPA (use evaluate to bypass overlay pointer interception)
      await clickLink(browser, '/target-page/my-post?search=foo')

      // Panel should transition to client navigation capture state
      await expectSpaPanel(browser)

      // Clean up
      await clearInstantModeCookie(browser)
    })

    test('should capture when CookieStore writes are not reflected in document.cookie', async ({
      browser,
    }) => {
      await openHomeWithTargetPageWarmup(browser)
      await disableCookieStoreSet(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await expectPendingPanel(browser)

      await clickLink(browser, '/target-page/my-post?search=foo')
      await expectSpaPanel(browser)
      await expectTargetPageSpaShell(browser)

      await clearInstantModeCookie(browser)
    })

    test('should show loading skeleton during SPA navigation after clicking Start', async ({
      browser,
    }) => {
      await openHomeWithTargetPageWarmup(browser)

      await openInstantNavPanel(browser)

      // Click Start to activate the navigation lock
      await clickStartCapturing(browser)

      // Navigate to target page via SPA (use evaluate to bypass overlay pointer interception)
      await clickLink(browser, '/target-page/my-post?search=foo')

      // Dynamic data should be suspended under the lock.
      await browser
        .locator('[data-testid="dynamic-skeleton"]')
        .waitFor({ state: 'visible', timeout: waitForTimeout })
      expect(await browser.locator('[data-testid="dynamic-content"]').count()).toBe(0)

      // Clean up
      await clearInstantModeCookie(browser)
    })

    test('should continue capturing loading navigations when starting on a dynamic route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/post/1')
      await clearInstantModeCookie(browser)
      await browser.locator('[data-testid="post"]').first().waitFor({ timeout: 10_000 })
      await waitForAppHydration(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await expectPendingPanel(browser)

      await clickLink(browser, '/post/2')
      await expectSpaPanel(browser)
      await expectPostLoadingAt('/post/2', browser)

      await clickLink(browser, '/post/1')
      await expectPostLoadingAt('/post/1', browser)
    })

    test('should continue capturing loading navigations after starting on the home route', async ({
      browser,
    }) => {
      await openHomeWithTargetPageWarmup(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await expectPendingPanel(browser)

      await clickLink(browser, '/post/1')
      await expectSpaPanel(browser)
      await expectPostLoadingAt('/post/1', browser)

      await clickLink(browser, '/post/2')
      await expectPostLoadingAt('/post/2', browser)
    })
  })
})
