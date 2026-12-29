// Ported from test/e2e/link-on-navigate-prop/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../support/live-page.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('<Link /> onNavigate prop', () => {
  const next = createNextApp({ source: 'test/e2e/link-on-navigate-prop/index.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const routers = [
    { name: 'App Router', path: '/app-router' },
    { name: 'Pages Router', path: '/pages-router' },
  ]

  routers.forEach(({ name, path }) => {
    test.describe(name, () => {
      test('should trigger onClick but not onNavigate when using modifier key', async ({
        browser,
      }) => {
        await openPage(browser, next, path)

        // Check initial state
        await expect(browser.locator('#is-clicked')).toHaveText('isClicked: false')
        await expect(browser.locator('#is-navigated')).toHaveText('isNavigated: false')

        // Click with modifier key based on OS to open in new window
        const platform = process.platform
        const modifierKey = platform === 'darwin' ? 'Meta' : 'Control'

        // First press down the modifier key
        await browser.keyboard.down(modifierKey)

        // Click the link while the modifier key is pressed
        await browser.locator('#link-to-subpage').click()

        // Release the modifier key
        await browser.keyboard.up(modifierKey)

        await waitForIdleNetwork()

        // Should trigger onClick but not onNavigate
        await expect(browser.locator('#is-clicked')).toHaveText('isClicked: true')
        await expect(browser.locator('#is-navigated')).toHaveText('isNavigated: false')
      })

      test('should trigger both onClick and onNavigate for internal navigation', async ({
        browser,
      }) => {
        await openPage(browser, next, path)

        // Check initial state
        await expect(browser.locator('#is-clicked')).toHaveText('isClicked: false')
        await expect(browser.locator('#is-navigated')).toHaveText('isNavigated: false')

        // Click internal link
        await browser.locator('#link-to-subpage').click()
        await waitForIdleNetwork()

        // Should trigger both onClick and onNavigate
        await expect(browser.locator('#is-clicked')).toHaveText('isClicked: true')
        await expect(browser.locator('#is-navigated')).toHaveText('isNavigated: true')
      })

      test('should prevent navigation when onNavigate calls preventDefault', async ({
        browser,
      }) => {
        await openPage(browser, next, path)

        // Check initial state
        await expect(browser.locator('#is-locked')).toHaveText('isLocked: false')

        // Lock navigation
        await browser.locator('#toggle-lock').click()
        await expect(browser.locator('#is-locked')).toHaveText('isLocked: true')

        // Try to navigate
        await browser.locator('#link-to-subpage').click()
        await waitForIdleNetwork()

        // Should trigger onClick but not navigate or trigger onNavigate
        await expect(browser.locator('#is-clicked')).toHaveText('isClicked: true')
        await expect(browser.locator('#is-navigated')).toHaveText('isNavigated: false')

        // Verify we're still on the same page
        expect(await browser.url()).toContain(path)
      })

      test('should only trigger onClick for external links with target="_blank"', async ({
        browser,
      }) => {
        await openPage(browser, next, path)

        // Check initial state
        await expect(browser.locator('#is-clicked')).toHaveText('isClicked: false')
        await expect(browser.locator('#is-navigated')).toHaveText('isNavigated: false')

        // We can't fully test the new window, but we can verify the events are triggered
        await browser.locator('#external-link-with-target').click()
        await waitForIdleNetwork()

        // Should only trigger onClick for external links with target
        await expect(browser.locator('#is-clicked')).toHaveText('isClicked: true')
        await expect(browser.locator('#is-navigated')).toHaveText('isNavigated: false')
      })

      test('should only trigger onClick for download links', async ({ browser }) => {
        await openPage(browser, next, path)

        // Check initial state
        await expect(browser.locator('#is-clicked')).toHaveText('isClicked: false')
        await expect(browser.locator('#is-navigated')).toHaveText('isNavigated: false')

        // Click download link
        await browser.locator('#download-link').click()
        await waitForIdleNetwork()

        // Should trigger both onClick and onNavigate for download links
        await expect(browser.locator('#is-clicked')).toHaveText('isClicked: true')
        await expect(browser.locator('#is-navigated')).toHaveText('isNavigated: false')
      })

      test('should only trigger both onClick for external links', async ({ browser }) => {
        const alerts: string[] = []
        await browser.onDialog(async (dialog) => {
          alerts.push(dialog.message)
          await dialog.dismiss()
        })
        await openPage(browser, next, path)

        await browser.locator('#external-link').click()
        await waitForIdleNetwork()

        expect(alerts).toEqual(['onClick'])
      })

      test('should replace history state for external links with replace prop', async ({
        browser,
      }) => {
        // An unhandled dialog is dismissed in the source.
        await browser.onDialog('dismiss')
        await openPage(browser, next, path)

        // Get initial history length
        const initialLength = await browser.evaluate('history.length')

        // Click external link with replace
        await browser.locator('#external-link-with-replace').click()
        await waitForIdleNetwork()

        // Verify history length hasn't changed (replace instead of push)
        const finalLength = await browser.evaluate('history.length')
        expect(finalLength).toBe(initialLength)
      })
    })
  })
})
