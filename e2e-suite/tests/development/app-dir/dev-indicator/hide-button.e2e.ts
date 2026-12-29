// Ported from test/development/app-dir/dev-indicator/hide-button.test.ts
// Sandbox: fresh
import { setTimeout as waitFor } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlayBrowser } from '../../../../support/overlay.ts'

const { waitForDevToolsIndicator, assertNoDevToolsIndicator, toggleDevToolsIndicatorPopover } =
  await loadRepoHelper<typeof import('../../../../../test/lib/next-test-utils.ts')>(
    'test/lib/next-test-utils.ts'
  )

const COOLDOWN = 3000

const hasOverlayTheme = (browser: Browser, theme: string) =>
  browser.evaluate(
    (name: string) => document.querySelector('nextjs-portal')?.classList.contains(name) ?? false,
    theme
  )

test.describe('dev indicator - Hide DevTools Button', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/dev-indicator/hide-button.test.ts',
    setup: { env: { __NEXT_DEV_INDICATOR_COOLDOWN_MS: `${COOLDOWN}` } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should show the dev indicator when the server is manually restarted', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await toggleDevToolsIndicatorPopover(overlayBrowser(browser))
    await browser.locator('[data-preferences]').first().click()
    await browser.locator('[data-hide-dev-tools]').first().click()

    await assertNoDevToolsIndicator(overlayBrowser(browser))
    await expect(browser.locator('.indicator-visibility-notice').first()).toContainText(
      'to show it'
    )

    await next.call('stop')
    await next.call('start')

    await openPage(browser, next, '/')
    await browser.reload()
    await waitForDevToolsIndicator(overlayBrowser(browser))
  })

  test('should still hide the dev indicator after reloading the page', async ({ browser }) => {
    await openPage(browser, next, '/')

    await toggleDevToolsIndicatorPopover(overlayBrowser(browser))
    await browser.locator('[data-preferences]').first().click()
    await browser.locator('[data-hide-dev-tools]').first().click()

    await assertNoDevToolsIndicator(overlayBrowser(browser))
    await browser.reload()
    // Still hidden after reload
    await assertNoDevToolsIndicator(overlayBrowser(browser))
  })

  test('should show the dev indicator after cooldown period has passed', async ({ browser }) => {
    await next.call('stop')
    await next.call('start')

    await openPage(browser, next, '/')

    await toggleDevToolsIndicatorPopover(overlayBrowser(browser))
    await browser.locator('[data-preferences]').first().click()
    await browser.locator('[data-hide-dev-tools]').first().click()

    await assertNoDevToolsIndicator(overlayBrowser(browser))

    // Wait for `__NEXT_DEV_INDICATOR_COOLDOWN` to pass.
    await waitFor(COOLDOWN)

    await browser.reload()
    await waitForDevToolsIndicator(overlayBrowser(browser))
  })

  test('should visibly record a shortcut and let it toggle visibility immediately after saving', async ({
    browser,
  }) => {
    await next.call('stop')
    await next.call('start')
    await openPage(browser, next, '/')
    await toggleDevToolsIndicatorPopover(overlayBrowser(browser))
    await browser.locator('[data-preferences]').first().click()
    // The outgoing menu keeps its outside-click handler during its exit
    // animation. Wait for it to unmount before clicking inside Preferences,
    // or the click closes Preferences again.
    await expect(browser.locator('[data-preferences]')).toHaveCount(0, { timeout: 3000 })
    await expect(browser.locator('.indicator-preference').first()).toContainText('Shortcut')
    await browser.locator('.shortcut-recorder-button').first().click()
    await expect(browser.locator('.shortcut-recorder-button').first()).toContainText(
      'Press shortcut'
    )

    async function pressShortcut() {
      await browser.keyboard.down('Control')
      await browser.keyboard.down('Shift')
      await browser.keyboard.down('h')
      await browser.keyboard.up('h')
      await browser.keyboard.up('Shift')
      await browser.keyboard.up('Control')
    }

    await pressShortcut()
    const status = browser.locator('.shortcut-recorder-status-message').first()
    await status.waitFor({ timeout: 5000 })
    await expect(status).toContainText('Shortcut saved', { timeout: 3000 })

    // A configuration update from another dev-server client must not replace
    // the locally recorded binding or pass arbitrary tokens to its renderer.
    const response = await fetch(next.url + '/__nextjs_devtools_config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hideShortcut: '__proto__', theme: 'dark' }),
    })
    expect(response.status).toBe(204)
    await expect(async () => {
      expect(await hasOverlayTheme(browser, 'dark')).toBe(true)
      expect(await browser.locator('.shortcut-recorder-button').first().textContent()).toContain(
        'H'
      )
    }).toPass({ timeout: 3000 })

    // Recording must end after saving, even while the recorder retains focus.
    await pressShortcut()
    await expect(() => assertNoDevToolsIndicator(overlayBrowser(browser))).toPass({
      timeout: 3000,
    })
    await expect(browser.locator('.indicator-visibility-notice').first()).toContainText(
      'to show it'
    )
    await pressShortcut()
    await waitForDevToolsIndicator(overlayBrowser(browser))
    await expect(browser.locator('.indicator-visibility-notice')).toHaveCount(0, { timeout: 3000 })

    await toggleDevToolsIndicatorPopover(overlayBrowser(browser))
    await browser.locator('[data-preferences]').first().click()
    await browser.locator('[data-hide-dev-tools]').first().click()
    await assertNoDevToolsIndicator(overlayBrowser(browser))
    await browser.locator('.indicator-visibility-notice button').first().click()
    await waitForDevToolsIndicator(overlayBrowser(browser))
    await browser.reload()
    await waitForDevToolsIndicator(overlayBrowser(browser))

    // The local binding survives reload without a server-side preference.
    await pressShortcut()
    await assertNoDevToolsIndicator(overlayBrowser(browser))
    await pressShortcut()
    await waitForDevToolsIndicator(overlayBrowser(browser))
  })

  test('does not install a shortcut sent by another dev-server client', async ({ browser }) => {
    await next.call('stop')
    await next.call('start')
    await openPage(browser, next, '/')
    await waitForDevToolsIndicator(overlayBrowser(browser))
    const response = await fetch(next.url + '/__nextjs_devtools_config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hideShortcut: 'KeyJ', theme: 'light' }),
    })
    expect(response.status).toBe(204)
    await expect.poll(() => hasOverlayTheme(browser, 'light'), { timeout: 3000 }).toBe(true)
    await browser.keyboard.down('j')
    await browser.keyboard.up('j')
    await waitForDevToolsIndicator(overlayBrowser(browser))
  })
})
