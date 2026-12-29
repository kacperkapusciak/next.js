// Ported from test/e2e/app-dir/segment-cache/refresh/segment-cache-refresh.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../../support/open.ts'
import { createRouterAct } from '../../../../../support/router-act.ts'

// Disabled because too flaky
test.describe('segment cache (refresh)', { skip: 'Disabled because too flaky' }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/refresh/segment-cache-refresh.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())
  if (isNextDev) {
    test('disabled in development', () => {})
    return
  }

  test('router.refresh() refreshes both cached and dynamic data', async ({ browser }) => {
    // Load the main Dashboard page. This will render the nav bar into the
    // @navbar slot.
    let page!: LivePage
    await openPage(browser, next, '/dashboard', {
      beforePageLoad(p) {
        page = p
      },
    })
    const act = createRouterAct(page)

    // Navigate to the Analytics page. The analytics page does not match the
    // @navbar slot, so the client reuses the one that was rendered by the
    // previous page.
    await act(async () => {
      const toggleAnalyticsLink = browser.locator(
        'input[data-link-accordion="/dashboard/analytics"]'
      )
      await toggleAnalyticsLink.waitFor({ timeout: 5_000 })
      await toggleAnalyticsLink.click()
      const link = browser.locator('a[href="/dashboard/analytics"]')
      await link.waitFor({ timeout: 5_000 })
      await link.click()
    })

    // Reveal the link to the docs page to prefetch it.
    await act(
      async () => {
        const toggleDocsLink = browser.locator('input[data-link-accordion="/docs"]')
        await toggleDocsLink.waitFor({ timeout: 5_000 })
        await toggleDocsLink.click()
      },
      {
        includes: 'Static docs page',
      }
    )

    // Click the client refresh button and confirm the navigation bar is
    // re-rendered, even though it's not part of the Analytics page.
    await act(async () => {
      const refreshButton = browser.locator('#client-refresh-button')
      await refreshButton.waitFor({ timeout: 5_000 })
      await refreshButton.click()
    }, [
      {
        includes: 'Navbar dynamic render counter',
      },
      {
        // router.refresh() also purges Cache Components from the client cache,
        // so we must re-prefetch the docs page
        includes: 'Static docs page',
      },
    ])

    const navbarDynamicRenderCounter = browser.locator('#navbar-dynamic-render-counter')
    await navbarDynamicRenderCounter.waitFor({ timeout: 5_000 })
    // If this is still 0, then the nav bar was not successfully refreshed
    await expect(navbarDynamicRenderCounter).toHaveText('1')
  })

  test('Server Action refresh() refreshes dynamic data only, not cached', async ({ browser }) => {
    // Load the main Dashboard page. This will render the nav bar into the
    // @navbar slot.
    let page!: LivePage
    await openPage(browser, next, '/dashboard', {
      beforePageLoad(p) {
        page = p
      },
    })
    const act = createRouterAct(page)

    // Navigate to the Analytics page. The analytics page does not match the
    // @navbar slot, so the client reuses the one that was rendered by the
    // previous page.
    await act(async () => {
      const toggleAnalyticsLink = browser.locator(
        'input[data-link-accordion="/dashboard/analytics"]'
      )
      await toggleAnalyticsLink.waitFor({ timeout: 5_000 })
      await toggleAnalyticsLink.click()
      const link = browser.locator('a[href="/dashboard/analytics"]')
      await link.waitFor({ timeout: 5_000 })
      await link.click()
    })

    // Reveal the link to the docs page to prefetch it.
    await act(
      async () => {
        const toggleDocsLink = browser.locator('input[data-link-accordion="/docs"]')
        await toggleDocsLink.waitFor({ timeout: 5_000 })
        await toggleDocsLink.click()
      },
      {
        includes: 'Static docs page',
      }
    )

    // Click the server refresh button and confirm the navigation bar is
    // re-rendered, even though it's not part of the Analytics page.
    await act(async () => {
      const refreshButton = browser.locator('#server-refresh-button')
      await refreshButton.waitFor({ timeout: 5_000 })
      await refreshButton.click()
    }, [
      {
        includes: 'Navbar dynamic render counter',
      },
      {
        // The server form of refresh() does _not_ purge Cache Components from
        // the client cache, so we shouldn't need to re-prefetch the docs page.
        includes: 'Static docs page',
        block: 'reject',
      },
    ])

    const navbarDynamicRenderCounter = browser.locator('#navbar-dynamic-render-counter')
    await navbarDynamicRenderCounter.waitFor({ timeout: 5_000 })
    // If this is still 0, then the nav bar was not successfully refreshed
    await expect(navbarDynamicRenderCounter).toHaveText('1')

    // Confirm that navigating the the docs page does not require any
    // additional requests.
    await act(async () => {
      const link = browser.locator('a[href="/docs"]')
      await link.waitFor({ timeout: 5_000 })
      await link.click()
      const docsPage = browser.locator('#docs-page')
      await docsPage.waitFor({ timeout: 5_000 })
      await expect(docsPage).toHaveText('Static docs page')
    }, 'no-requests')
  })

  test('re-navigation to a fully static page does not overwrite dynamic slots with default content', async ({
    browser,
  }) => {
    // Load the main Dashboard page. The @navbar slot renders dynamic content
    // (connection() + randomUUID()), but the @main slot is static.
    let page!: LivePage
    await openPage(browser, next, '/dashboard', {
      beforePageLoad(p) {
        page = p
      },
    })
    const act = createRouterAct(page)

    // Navigate to the Analytics page. This is a fully static page (both the
    // @main/analytics slot and the @navbar/default slot are static), so the
    // server responds with a Static completeness marker. The client writes
    // all segments into the segment cache.
    await act(async () => {
      const toggleAnalyticsLink = browser.locator(
        'input[data-link-accordion="/dashboard/analytics"]'
      )
      await toggleAnalyticsLink.waitFor({ timeout: 5_000 })
      await toggleAnalyticsLink.click()
      const link = browser.locator('a[href="/dashboard/analytics"]')
      await link.waitFor({ timeout: 5_000 })
      await link.click()
    })

    // Navigate back to the Dashboard page.
    await act(async () => {
      const toggleDashboardLink = browser.locator('input[data-link-accordion="/dashboard"]')
      await toggleDashboardLink.waitFor({ timeout: 5_000 })
      await toggleDashboardLink.click()
      const link = browser.locator('a[href="/dashboard"]')
      await link.waitFor({ timeout: 5_000 })
      await link.click()
    })

    // Navigate to the Analytics page again. Since it's fully static and was
    // already visited, this should be served entirely from the segment cache
    // without any server requests.
    await act(async () => {
      const link = browser.locator('a[href="/dashboard/analytics"]')
      await link.waitFor({ timeout: 5_000 })
      await link.click()
    }, 'no-requests')

    // Verify the navbar still shows the dynamic content from the original
    // /dashboard render, not the static @navbar/default.tsx content.
    const navbarDynamicRenderCounter = browser.locator('#navbar-dynamic-render-counter')
    await navbarDynamicRenderCounter.waitFor({ timeout: 5_000 })
    await expect(navbarDynamicRenderCounter).toHaveText('0')
  })
})
