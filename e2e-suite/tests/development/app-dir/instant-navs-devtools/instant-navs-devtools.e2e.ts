// Ported from test/development/app-dir/instant-navs-devtools/instant-navs-devtools.test.ts
import { setTimeout as wait } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// The helpers below port `instant-navs-devtools.util.ts`.

/** The default timeout of the old wrapper's page. */
const pageTimeout = 60_000

async function waitForPanelRouterTransition() {
  // Run all the necessary CSS transitions
  // and click-outside event handler adjustment due to cascading update.
  // MENU_DURATION_MS + some flakiness buffer
  await wait(200 + 50)
}

const readCookie = (browser: Browser) => browser.evaluate(() => document.cookie)

async function waitForInstantModeCookie(browser: Browser) {
  await expect
    .poll(() => readCookie(browser), { timeout: 3_000 })
    .toMatch(/next-instant-navigation-testing=[^;]+/)
}

async function clearInstantModeCookie(browser: Browser) {
  await browser.evaluate(() => {
    document.cookie = 'next-instant-navigation-testing=; path=/; max-age=0'
    return null
  })
}

async function waitForInstantModeCookieAbsent(browser: Browser) {
  await expect
    .poll(() => readCookie(browser), { timeout: 3_000 })
    .not.toContain('next-instant-navigation-testing=')
}

async function clickStartCapturing(browser: Browser) {
  await browser.locator('#instant-nav-pause-toggle').click({ timeout: pageTimeout })
  await waitForInstantModeCookie(browser)
}

async function clickResume(browser: Browser) {
  await browser
    .locator('.instant-nav-debugger-paused-button')
    .filter({ hasText: 'Resume' })
    .click({ timeout: pageTimeout })
}

async function getInstantNavPanel(browser: Browser) {
  const panel = browser.locator('.instant-nav-panel').first()
  await panel.waitFor({ timeout: 5_000 })
  return panel
}

async function closePanelViaHeader(browser: Browser) {
  await browser.locator('#_next-devtools-panel-close').first().click()
}

async function waitForHomeTitle(browser: Browser) {
  await browser.locator('[data-testid="home-title"]').first().waitFor({ timeout: 10_000 })
}

async function waitForAppHydration(browser: Browser) {
  await browser
    .locator('[data-testid="app-hydration-marker"][data-hydrated="true"]')
    .first()
    .waitFor({ timeout: 10_000 })
}

async function toggleDevToolsIndicatorPopover(browser: Browser) {
  const devToolsIndicator = browser.locator('nextjs-portal [data-nextjs-dev-tools-button]:visible')
  await devToolsIndicator.waitFor({ timeout: 5_000 })
  await devToolsIndicator.click({ timeout: pageTimeout })
}

async function openInstantNavPanel(browser: Browser) {
  await toggleDevToolsIndicatorPopover(browser)
  await waitForPanelRouterTransition()
  await browser.locator('[data-instant-nav]').first().click()

  await getInstantNavPanel(browser)
  await waitForPanelRouterTransition()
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

async function expectIdlePanel(browser: Browser) {
  await expectInstantNavPanelText(
    browser,
    'Pause on navigations',
    'When enabled, every navigation will pause so you can inspect the loading shell before resuming.'
  )
}

async function expectPendingPanel(browser: Browser) {
  await expectInstantNavPanelText(
    browser,
    'Waiting for navigation',
    'Click any link or refresh the page to inspect the shell.',
    'Pause on navigations'
  )
}

async function expectMpaPanel(browser: Browser) {
  await expectInstantNavPanelText(
    browser,
    'Debugger paused',
    'Resume',
    'Loading shell',
    "You're viewing the shell for this page's initial load.",
    'TARGET'
  )
}

async function expectTargetPageMpaShell(browser: Browser) {
  await browser.locator('[data-testid="dynamic-skeleton"]').waitFor({ timeout: pageTimeout })
  await browser.locator('[data-testid="param-skeleton"]').waitFor({ timeout: pageTimeout })
  await browser.locator('[data-testid="search-param-skeleton"]').waitFor({ timeout: pageTimeout })
  expect(await browser.locator('[data-testid="dynamic-content"]').count()).toBe(0)
  expect(await browser.locator('[data-testid="param-value"]').count()).toBe(0)
  expect(await browser.locator('[data-testid="search-param-value"]').count()).toBe(0)
}

async function expectTargetPageRendered(browser: Browser) {
  await browser.locator('[data-testid="dynamic-content"]').waitFor({ timeout: 30_000 })
}

test.describe('instant-nav-panel', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/instant-navs-devtools/instant-navs-devtools.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('idle state', () => {
    test('should open panel in the idle state', async ({ browser }) => {
      await openPage(browser, next, '/')
      await clearInstantModeCookie(browser)
      await waitForHomeTitle(browser)

      await openInstantNavPanel(browser)

      // Panel should show the idle helper copy and capture controls.
      await expectInstantNavPanelText(
        browser,
        'Pause on navigations',
        'When enabled, every navigation will pause so you can inspect the loading shell before resuming.'
      )

      // Cookie should NOT be set yet (only set when user starts capturing)
      expect(await readCookie(browser)).not.toContain('next-instant-navigation-testing=')

      // Clean up
      await clearInstantModeCookie(browser)
    })

    test('should not set cookie when closing panel from idle state', async ({ browser }) => {
      await openPage(browser, next, '/')
      await clearInstantModeCookie(browser)
      await waitForHomeTitle(browser)

      await openInstantNavPanel(browser)

      // Verify cookie is NOT set (panel opened without activating lock)
      expect(await readCookie(browser)).not.toContain('next-instant-navigation-testing=')

      // Close panel via X button
      await closePanelViaHeader(browser)

      // Cookie should still not be set, and no reload should happen
      await waitForInstantModeCookieAbsent(browser)
    })
  })

  test.describe('awaiting navigation state', () => {
    test('should reset the panel and app when pressing the close button from awaiting navigation', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await clearInstantModeCookie(browser)
      await waitForHomeTitle(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await expectPendingPanel(browser)

      // The pending text appears before the panel finishes expanding. Its
      // header can move out from under the pointer during the click.
      await browser
        .locator('.instant-nav-content-container')
        .waitFor({ state: 'attached', timeout: pageTimeout })
      await browser.evaluate(async () => {
        const el = [...document.querySelectorAll('nextjs-portal')]
          .map((portal) => portal.shadowRoot?.querySelector('.instant-nav-content-container'))
          .find(Boolean)!
        await Promise.all(el.getAnimations().map((animation) => animation.finished))
        return null
      })
      await closePanelViaHeader(browser)
      await waitForInstantModeCookieAbsent(browser)
      await browser
        .locator('.instant-nav-panel')
        .waitFor({ state: 'detached', timeout: pageTimeout })
      await waitForHomeTitle(browser)
      await waitForAppHydration(browser)

      await reopenInstantNavPanelFromMenu(browser)
      await expectIdlePanel(browser)
    })
  })

  test.describe('MPA captures', () => {
    test('should keep the paused banner readable with an explicit light or dark theme', async ({
      browser,
    }) => {
      await openPage(browser, next, '/target-page/my-post?search=foo')
      await clearInstantModeCookie(browser)
      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await browser.reload()
      await expectMpaPanel(browser)

      for (const theme of ['dark', 'light']) {
        const colors = await browser.evaluate((theme: string) => {
          const portal = document.querySelector('nextjs-portal')!
          portal.classList.remove('dark', 'light')
          portal.classList.add(theme)
          const banner = portal.shadowRoot!.querySelector('.instant-nav-debugger-paused')!
          const button = banner.querySelector('button')!
          return {
            text: getComputedStyle(banner).color,
            background: getComputedStyle(banner).backgroundColor,
            buttonText: getComputedStyle(button).color,
            buttonBackground: getComputedStyle(button).backgroundColor,
          }
        }, theme)
        function luminance(color: string) {
          const [red, green, blue] = color.match(/\d+/g)!.map((channel) => {
            const value = Number(channel) / 255
            return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
          })
          return 0.2126 * red + 0.7152 * green + 0.0722 * blue
        }
        function contrast(foreground: string, background: string) {
          const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
          return (values[0] + 0.05) / (values[1] + 0.05)
        }
        expect(contrast(colors.text, colors.background)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(colors.buttonText, colors.buttonBackground)).toBeGreaterThanOrEqual(4.5)
      }
      await clearInstantModeCookie(browser)
    })

    test('should show page load state after clicking Start and refreshing', async ({ browser }) => {
      await openPage(browser, next, '/target-page/my-post?search=foo')
      await clearInstantModeCookie(browser)

      await openInstantNavPanel(browser)

      await clickStartCapturing(browser)
      await browser.reload()
      await getInstantNavPanel(browser)

      await expectMpaPanel(browser)
    })

    test('should auto-open panel on page load when cookie is already set', async ({ browser }) => {
      await openPage(browser, next, '/')
      await clearInstantModeCookie(browser)
      await waitForHomeTitle(browser)

      // Open the panel and click Start to set the cookie
      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)

      // Reload — the cookie persists, so the panel should auto-open
      await browser.reload()
      await waitForHomeTitle(browser)

      await expectInstantNavPanelText(
        browser,
        'Loading shell',
        "You're viewing the shell for this page's initial load."
      )

      // Clean up
      await clearInstantModeCookie(browser)
    })

    test('should reset the panel and app when pressing the close button from captured MPA state', async ({
      browser,
    }) => {
      await openPage(browser, next, '/target-page/my-post?search=foo')
      await clearInstantModeCookie(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await browser.reload()
      await getInstantNavPanel(browser)
      await expectMpaPanel(browser)
      await expectTargetPageMpaShell(browser)

      await closePanelViaHeader(browser)
      await waitForPanelRouterTransition()
      await waitForInstantModeCookieAbsent(browser)
      await expectTargetPageRendered(browser)

      await reopenInstantNavPanelFromMenu(browser)
      await expectIdlePanel(browser)
    })

    test('should keep params and searchParams RSC content suspended for a captured MPA page load', async ({
      browser,
    }) => {
      await openPage(browser, next, '/target-page/my-post?search=foo')
      await clearInstantModeCookie(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await browser.reload()
      await getInstantNavPanel(browser)
      await expectMpaPanel(browser)

      await expectTargetPageMpaShell(browser)
    })

    test('should show MPA state after clicking a link that crosses root layouts', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await clearInstantModeCookie(browser)
      await waitForHomeTitle(browser)
      await waitForAppHydration(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await expectPendingPanel(browser)
      await browser.evaluate(() => {
        document.querySelector<HTMLAnchorElement>('#link-to-mpa-target')!.click()
        return null
      })
      await browser.locator('[data-testid="mpa-target-title"]').first().waitFor({ timeout: 10_000 })
      await getInstantNavPanel(browser)

      await expectMpaPanel(browser)
      await browser
        .locator('[data-testid="mpa-dynamic-skeleton"]')
        .waitFor({ timeout: pageTimeout })
      expect(await browser.locator('[data-testid="mpa-dynamic-content"]').count()).toBe(0)
    })

    test('should restart capture and return to awaiting navigation after resuming from MPA state', async ({
      browser,
    }) => {
      await openPage(browser, next, '/target-page/my-post?search=foo')
      await clearInstantModeCookie(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await browser.reload()
      await getInstantNavPanel(browser)
      await expectMpaPanel(browser)
      await expectTargetPageMpaShell(browser)
      await waitForAppHydration(browser)

      await clickResume(browser)
      await expectPendingPanel(browser)
      await expectTargetPageRendered(browser)
      await waitForInstantModeCookie(browser)
    })
  })
})
