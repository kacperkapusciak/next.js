// Ported from test/e2e/app-dir/use-offline/use-offline.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate, forceGateLazy } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

test.describe('useOffline', { skip: forceGate('prefetching') }, () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/use-offline/use-offline.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.beforeEach(() => forceGateLazy(next, 'useOffline'))

  test('retries navigation after connectivity is restored', async ({ browser }) => {
    let act!: ReturnType<typeof createRouterAct>
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Verify we're on the home page and online
    await expect(browser.locator('#home')).toContainText('Home')
    await expect(browser.locator('#offline-status').first()).toHaveText('online')

    // Prefetch the destination link
    await act(async () => {
      const toggle = browser.locator('input[data-link-accordion="/destination"]')
      await toggle.click()
    })

    // Go offline, then click the link. The prefetched static shell should
    // render immediately (from the cache), but the dynamic content behind
    // the Suspense boundary won't load.
    // Fires the browser's native offline event and blocks all requests at the
    // network layer.
    await browser.setNetwork('offline')

    const link = browser.locator('a[href="/destination"]')
    await link.click()

    // The destination page's static shell renders from the prefetch cache.
    await browser.locator('#destination-content').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#destination-content')).toContainText('Destination page', {
      timeout: 3_000,
    })

    // The Suspense fallback is visible and shows the offline indicator.
    await expect(browser.locator('#destination-loading')).toContainText('Waiting for data...')
    // useOffline() returns true in both the layout and the Suspense fallback.
    await expect(browser.locator('#offline-status').first()).toHaveText('offline')
    await expect(browser.locator('#destination-loading')).toContainText('offline')

    // The dynamic content hasn't loaded yet.
    expect(await browser.locator('#destination-dynamic').count()).toBe(0)

    // Restore connectivity. The dynamic content should stream in.
    await browser.setNetwork('online')

    await browser.locator('#destination-dynamic').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#destination-dynamic')).toHaveText('Dynamic data loaded', {
      timeout: 3_000,
    })

    // useOffline() should return false after reconnection
    await expect(browser.locator('#offline-status').first()).toHaveText('online')
  })

  test('shows offline indicator even without prefetch data', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(browser.locator('#home')).toContainText('Home')
    await expect(browser.locator('#offline-status').first()).toHaveText('online')

    // Go offline BEFORE revealing the link — no prefetch will happen.
    // Fires the browser's native offline event and blocks all requests at the
    // network layer.
    await browser.setNetwork('offline')

    // Reveal the link and click it. Both the prefetch and the navigation
    // fetch will fail since we're offline.
    const toggle = browser.locator('input[data-link-accordion="/destination"]')
    await toggle.click()
    const link = browser.locator('a[href="/destination"]')
    await link.click()

    // The optimistic update should still surface the offline state even
    // though the navigation is stuck in a pending transition with no
    // cached data at all.
    await expect(browser.locator('#offline-status').first()).toHaveText('offline', {
      timeout: 3_000,
    })
    expect(await browser.locator('#destination-content').count()).toBe(0)
    await expect(browser.locator('#home')).toContainText('Home')

    // Restore connectivity. Navigation should complete.
    await browser.setNetwork('online')

    await browser.locator('#destination-dynamic').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#destination-dynamic')).toHaveText('Dynamic data loaded', {
      timeout: 3_000,
    })
    await expect(browser.locator('#offline-status').first()).toHaveText('online')
  })

  test('updates offline indicator immediately on disconnect', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(browser.locator('#offline-status').first()).toHaveText('online')

    // Disconnect without performing any navigation. The offline event
    // should flip useOffline() to true immediately.
    // Fires the browser's native offline event and blocks all requests at the
    // network layer.
    await browser.setNetwork('offline')

    await expect(browser.locator('#offline-status').first()).toHaveText('offline', {
      timeout: 3_000,
    })

    // Reconnect. The online event triggers a connectivity check, and
    // useOffline() should flip back to false.
    await browser.setNetwork('online')

    await expect(browser.locator('#offline-status').first()).toHaveText('online', {
      timeout: 3_000,
    })
  })
})
