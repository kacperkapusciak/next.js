// Ported from test/development/app-dir/instant-navs-devtools/instant-navs-devtools-spa-controls.test.ts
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
  await browser.locator('#instant-nav-pause-toggle').click({ timeout: waitForTimeout })
  await waitForInstantModeCookie(browser)
}

async function clickLink(browser: Browser, href: string, id?: string) {
  await browser.evaluate(
    (selector: string) => {
      document.querySelector<HTMLAnchorElement>(selector)!.click()
      return null
    },
    id ? `#${id}` : `[href="${href}"]`
  )
}

async function clickResume(browser: Browser) {
  await browser
    .locator('.instant-nav-debugger-paused-button')
    .filter({ hasText: 'Resume' })
    .click({ timeout: waitForTimeout })
}

async function waitForInstantModeCookieAbsent(browser: Browser) {
  await expect
    .poll(() => browser.evaluate(() => document.cookie), { timeout: 3000 })
    .not.toContain('next-instant-navigation-testing=')
}

async function closePanelViaHeader(browser: Browser) {
  await browser.locator('#_next-devtools-panel-close').first().click()
}

async function waitForAppHydration(browser: Browser) {
  await browser
    .locator('[data-testid="app-hydration-marker"][data-hydrated="true"]')
    .first()
    .waitFor({ timeout: 10_000 })
}

async function toggleDevToolsIndicatorPopover(browser: Browser) {
  const indicator = browser.locator('nextjs-portal [data-nextjs-dev-tools-button]:visible')
  await indicator.waitFor({ timeout: 5000 })
  await indicator.click()
}

async function openInstantNavPanel(browser: Browser) {
  await toggleDevToolsIndicatorPopover(browser)
  await waitForPanelRouterTransition()
  await browser.locator('[data-instant-nav]').first().click()

  await browser.locator('.instant-nav-panel').first().waitFor({ timeout: 5000 })
  await waitForPanelRouterTransition()
}

async function expectInstantNavPanelText(browser: Browser, ...expectedText: string[]) {
  await browser.locator('.instant-nav-panel').first().waitFor({ timeout: 5000 })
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

async function isInstantNavPanelMounted(browser: Browser) {
  return browser.evaluate(() => {
    const portal = document.querySelector('nextjs-portal')
    const root = portal?.shadowRoot ?? document
    return Boolean(root.querySelector('.instant-nav-panel'))
  })
}

async function clickInstantNavMenuItemIfMounted(browser: Browser) {
  return browser.evaluate(() => {
    const portal = document.querySelector('nextjs-portal')
    const root = portal?.shadowRoot ?? document
    const element = root.querySelector<HTMLElement>('[data-instant-nav]')
    if (!element) {
      return false
    }
    element.click()
    return true
  })
}

async function reopenInstantNavPanelFromMenu(browser: Browser) {
  await expect(async () => {
    if (await isInstantNavPanelMounted(browser)) {
      return
    }
    if (await clickInstantNavMenuItemIfMounted(browser)) {
      return
    }
    await toggleDevToolsIndicatorPopover(browser)
    await waitForPanelRouterTransition()
    if (await isInstantNavPanelMounted(browser)) {
      return
    }
    if (await clickInstantNavMenuItemIfMounted(browser)) {
      return
    }
    throw new Error('Instant nav menu item was not available')
  }).toPass({ timeout: 5_000, intervals: [250] })
  await browser.locator('.instant-nav-panel').first().waitFor({ timeout: 5000 })
  await waitForPanelRouterTransition()
}

async function expectIdlePanel(browser: Browser) {
  await expectInstantNavPanelText(
    browser,
    'Pause on navigations',
    'When enabled, every navigation will pause so you can inspect the loading shell before resuming.'
  )
}

async function expectTargetPageRendered(browser: Browser) {
  await browser
    .locator('[data-testid="dynamic-content"]')
    .waitFor({ state: 'visible', timeout: 30_000 })
}

/** `elementByCss(selector).text()`: one read of the first match, once it is visible. */
async function elementText(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return (await element.textContent())!
}

test.describe('instant-nav-panel', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/instant-navs-devtools/instant-navs-devtools-spa-controls.test.ts',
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

  async function expectTargetPageSpaShellWithRuntimeData(browser: Browser) {
    await browser
      .locator('[data-testid="dynamic-skeleton"]')
      .waitFor({ state: 'visible', timeout: waitForTimeout })
    await browser
      .locator('[data-testid="param-value"]')
      .waitFor({ state: 'visible', timeout: waitForTimeout })
    await browser
      .locator('[data-testid="search-param-value"]')
      .waitFor({ state: 'visible', timeout: waitForTimeout })
    expect(await elementText(browser, '[data-testid="param-value"]')).toBe('slug=my-post')
    expect(await elementText(browser, '[data-testid="search-param-value"]')).toBe('?search=foo')
    expect(await browser.locator('[data-testid="dynamic-content"]').count()).toBe(0)
  }

  async function expectAwaitConnectionPageLoading(browser: Browser) {
    await expect
      .poll(() => elementText(browser, 'body'), { timeout: 30_000, intervals: [500] })
      .toContain('Loading await connection page...')
    expect(await browser.locator('[data-testid="dynamic-content"]').count()).toBe(0)
  }

  test.describe('SPA captures', () => {
    test('should reset the panel and app when pressing the close button from captured SPA state', async ({
      browser,
    }) => {
      await openHomeWithTargetPageWarmup(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await clickLink(browser, '/target-page/my-post?search=foo')
      await expectSpaPanel(browser)
      await expectTargetPageSpaShell(browser)

      await closePanelViaHeader(browser)
      await waitForPanelRouterTransition()
      await waitForInstantModeCookieAbsent(browser)
      await expectTargetPageRendered(browser)

      await reopenInstantNavPanelFromMenu(browser)
      await expectIdlePanel(browser)
    })

    test('should keep params and searchParams RSC content suspended for a captured SPA navigation', async ({
      browser,
    }) => {
      await openHomeWithTargetPageWarmup(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await clickLink(browser, '/target-page/my-post?search=foo')
      await expectSpaPanel(browser)

      await expectTargetPageSpaShell(browser)
    })

    test('should include runtime param and searchParam values in the captured SPA shell for a prefetch={true} link', async ({
      browser,
    }) => {
      await openHomeWithTargetPageWarmup(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await clickLink(browser, '/target-page/my-post?search=foo', 'link-to-target-prefetch')
      await expectSpaPanel(browser)

      await expectTargetPageSpaShellWithRuntimeData(browser)
    })

    test('works for repeat clicks to links with prefetch={true} (regression)', async ({
      browser,
    }) => {
      await openHomeWithTargetPageWarmup(browser)

      // 1. Enable the Nav Inspector and click the link
      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await clickLink(browser, '/target-page/my-post?search=foo', 'link-to-target-prefetch')
      await expectSpaPanel(browser)

      // 2. Close the Nav Inspector and navigate home
      await closePanelViaHeader(browser)
      await waitForPanelRouterTransition()
      await waitForInstantModeCookieAbsent(browser)
      await clickLink(browser, '/')
      await browser.locator('[data-testid="home-title"]').first().waitFor({ timeout: 10_000 })
      await waitForAppHydration(browser)

      // 3. Enable the inspector and click the link again. This used to hang
      // in a pending state while firing an infinite loop of prefetch
      // requests: the previous capture's runtime-prefetch entries survive in
      // the segment cache at concrete vary paths, shadowing the entries the
      // new capture's prefetch creates at the more generic shell vary paths,
      // so every scheduler pass discarded and refetched forever.
      await reopenInstantNavPanelFromMenu(browser)
      await expectIdlePanel(browser)
      await clickStartCapturing(browser)
      await clickLink(browser, '/target-page/my-post?search=foo', 'link-to-target-prefetch')
      await expectSpaPanel(browser)
    })

    test('should restart capture and return to awaiting navigation after resuming from SPA state', async ({
      browser,
    }) => {
      await openHomeWithTargetPageWarmup(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await clickLink(browser, '/target-page/my-post?search=foo')
      await expectSpaPanel(browser)

      await clickResume(browser)
      await expectPendingPanel(browser)
      await expectTargetPageRendered(browser)
      await waitForInstantModeCookie(browser)
    })

    test('should resume rendering a captured await connection navigation with loading.tsx', async ({
      browser,
    }) => {
      await openHomeWithTargetPageWarmup(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await clickLink(browser, '/await-connection')
      await expectSpaPanel(browser)
      await expectAwaitConnectionPageLoading(browser)

      await clickResume(browser)
      await expectPendingPanel(browser)
      await expectTargetPageRendered(browser)
      await waitForInstantModeCookie(browser)
    })
  })
})
