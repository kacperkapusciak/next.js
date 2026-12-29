// Ported from test/development/app-dir/instant-navs-devtools/instant-navs-devtools-lifecycle.test.ts
import { setTimeout as waitFor } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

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

async function waitForInstantModeCookieAbsent(browser: Browser) {
  await expect
    .poll(() => browser.evaluate(() => document.cookie), { timeout: 3000 })
    .not.toContain('next-instant-navigation-testing=')
}

async function toggleDevToolsIndicatorPopover(browser: Browser) {
  const indicator = browser.locator('nextjs-portal [data-nextjs-dev-tools-button]:visible')
  await indicator.waitFor({ timeout: 5000 })
  await indicator.click()
}

async function clickStartCapturing(browser: Browser) {
  await browser.locator('#instant-nav-pause-toggle').click()
  await waitForInstantModeCookie(browser)
}

async function closePanelViaHeader(browser: Browser) {
  await browser.locator('#_next-devtools-panel-close').first().click()
}

async function waitForAppHydration(browser: Browser) {
  await browser
    .locator('[data-testid="app-hydration-marker"][data-hydrated="true"]')
    .waitFor({ timeout: 10_000 })
}

async function openInstantNavPanel(browser: Browser) {
  await toggleDevToolsIndicatorPopover(browser)
  await waitForPanelRouterTransition()
  await browser.locator('[data-instant-nav]').first().click()

  await browser.locator('.instant-nav-panel').first().waitFor({ timeout: 5000 })
  await waitForPanelRouterTransition()
}

async function isInstantNavPanelMounted(browser: Browser) {
  return browser.evaluate(() => {
    const portal = document.querySelector('nextjs-portal')
    const root = portal?.shadowRoot ?? document
    return Boolean(root.querySelector('.instant-nav-panel'))
  })
}

async function expectPendingPanel(browser: Browser) {
  await expect(async () => {
    const text = await browser.locator('.instant-nav-panel').first().textContent()
    expect(text).toContain('Waiting for navigation')
    expect(text).toContain('Click any link or refresh the page to inspect the shell.')
    expect(text).toContain('Pause on navigations')
  }).toPass({ timeout: 3000 })
}

test.describe('instant-nav-panel', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/instant-navs-devtools/instant-navs-devtools-lifecycle.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function triggerAppError(browser: Browser) {
    await browser.evaluate(() => {
      document.querySelector<HTMLButtonElement>('[data-testid="trigger-error"]')!.click()
      return null
    })
  }

  async function waitForErrorToast(browser: Browser) {
    await expect
      .poll(
        () =>
          browser.evaluate(() => {
            const portal = document.querySelector('nextjs-portal')
            const root = portal?.shadowRoot ?? document
            return Boolean(root.querySelector('[data-issues-open]'))
          }),
        { timeout: 3000 }
      )
      .toBe(true)
  }

  async function clickErrorToast(browser: Browser) {
    await browser.locator('[data-issues-open]').first().click()
  }

  async function isErrorOverlayOpen(browser: Browser) {
    // The overlay can linger in the DOM (hidden via React Activity) after
    // closing, so key on data-rendered="true" rather than mere presence.
    return browser.evaluate(() => {
      const portal = document.querySelector('nextjs-portal')
      const root = portal?.shadowRoot ?? document
      return Boolean(root.querySelector('[data-nextjs-dialog-overlay][data-rendered="true"]'))
    })
  }

  async function readInstantPanelZIndex(browser: Browser) {
    return browser.evaluate(() => {
      const portal = document.querySelector('nextjs-portal')
      const root = portal?.shadowRoot
      const el = root?.querySelector('.dynamic-panel-container')
      return el ? Number(getComputedStyle(el).zIndex) : null
    })
  }

  test.describe('capture lifecycle', () => {
    test('ends the capture when opening the menu via the logo', async ({ browser }) => {
      await openPage(browser, next, '/')
      await clearInstantModeCookie(browser)
      await browser.locator('[data-testid="home-title"]').waitFor({ timeout: 10_000 })
      await waitForAppHydration(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await expectPendingPanel(browser)

      // Click the logo: opening the menu switches away from the instant panel,
      // which ends the capture.
      await toggleDevToolsIndicatorPopover(browser)
      await waitForPanelRouterTransition()

      // Leaving the panel for the menu releases the capture cookie.
      await waitForInstantModeCookieAbsent(browser)
    })

    test('ends the capture when pressing Escape (no error overlay open)', async ({ browser }) => {
      await openPage(browser, next, '/')
      await clearInstantModeCookie(browser)
      await browser.locator('[data-testid="home-title"]').waitFor({ timeout: 10_000 })
      await waitForAppHydration(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await expectPendingPanel(browser)

      await browser.keyboard.down('Escape')
      await browser.keyboard.up('Escape')

      await waitForPanelRouterTransition()
      await waitForInstantModeCookieAbsent(browser)
    })

    test('ends the capture when pressing the X close button', async ({ browser }) => {
      await openPage(browser, next, '/')
      await clearInstantModeCookie(browser)
      await browser.locator('[data-testid="home-title"]').waitFor({ timeout: 10_000 })
      await waitForAppHydration(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await expectPendingPanel(browser)

      await closePanelViaHeader(browser)

      await waitForPanelRouterTransition()
      await waitForInstantModeCookieAbsent(browser)
    })

    test('keeps the capture and panel mounted when opening the error overlay', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await clearInstantModeCookie(browser)
      await browser.locator('[data-testid="home-title"]').waitFor({ timeout: 10_000 })
      await waitForAppHydration(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await expectPendingPanel(browser)

      await triggerAppError(browser)
      await waitForErrorToast(browser)
      await clickErrorToast(browser)
      await expect.poll(() => isErrorOverlayOpen(browser), { timeout: 3000 }).toBe(true)

      // Capture survives and the panel stays mounted behind the overlay.
      await waitForInstantModeCookie(browser)
      expect(await isInstantNavPanelMounted(browser)).toBe(true)

      await clearInstantModeCookie(browser)
    })

    test('keeps the instant panel behind the error overlay', async ({ browser }) => {
      await openPage(browser, next, '/')
      await clearInstantModeCookie(browser)
      await browser.locator('[data-testid="home-title"]').waitFor({ timeout: 10_000 })
      await waitForAppHydration(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await triggerAppError(browser)
      await waitForErrorToast(browser)
      await clickErrorToast(browser)
      await expect.poll(() => isErrorOverlayOpen(browser), { timeout: 3000 }).toBe(true)

      await expect(async () => {
        const z = await readInstantPanelZIndex(browser)
        expect(z).not.toBeNull()
        expect(z).toBeLessThan(2147483646)
      }).toPass({ timeout: 3000 })

      await clearInstantModeCookie(browser)
    })

    test('closes the error overlay first on Escape and keeps the capture', async ({ browser }) => {
      await openPage(browser, next, '/')
      await clearInstantModeCookie(browser)
      await browser.locator('[data-testid="home-title"]').waitFor({ timeout: 10_000 })
      await waitForAppHydration(browser)

      await openInstantNavPanel(browser)
      await clickStartCapturing(browser)
      await triggerAppError(browser)
      await waitForErrorToast(browser)
      await clickErrorToast(browser)
      await expect.poll(() => isErrorOverlayOpen(browser), { timeout: 3000 }).toBe(true)

      // First Escape: the overlay closes, the capture survives.
      await browser.keyboard.down('Escape')
      await browser.keyboard.up('Escape')
      await expect.poll(() => isErrorOverlayOpen(browser), { timeout: 3000 }).toBe(false)
      await waitForInstantModeCookie(browser)
      expect(await isInstantNavPanelMounted(browser)).toBe(true)

      // Wait for the deferred errorOverlayOpenRef clear so the next ESC releases.
      await waitForPanelRouterTransition()

      // Second Escape: now the panel close releases the capture.
      await browser.keyboard.down('Escape')
      await browser.keyboard.up('Escape')
      await waitForInstantModeCookieAbsent(browser)

      await clearInstantModeCookie(browser)
    })
  })
})
