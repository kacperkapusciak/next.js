// Ported from test/e2e/app-dir/instant-navigation-testing-api/instant-navigation-testing-api.test.ts
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import {
  instant,
  setupInstantNavigationTesting,
  visible,
} from './instant-navigation-testing-api.util.ts'

/**
 * Tests for the Instant Navigation Testing API.
 *
 * The `instant` helper allows tests to assert on the prefetched UI state
 * before dynamic data streams in. This enables deterministic testing of
 * loading states without race conditions.
 *
 * Usage example:
 *
 *   await instant(page, async () => {
 *     await browser.locator('a[href="/products/123"]').click()
 *     // Assert on the prefetched loading UI
 *     await expect(browser.locator('[data-testid="loading-shell"]')).toBeVisible()
 *     // Dynamic content hasn't streamed in yet
 *     expect(await browser.locator('[data-testid="price"]').count()).toBe(0)
 *   })
 *   // After exiting instant(), dynamic content streams in
 *   await expect(browser.locator('[data-testid="price"]')).toBeVisible()
 *
 * NOTE: This API is not exposed in production builds by default. These tests
 * use the experimental.exposeTestingApiInProductionBuild flag to enable the
 * API in production mode for testing purposes.
 */

const source =
  'test/e2e/app-dir/instant-navigation-testing-api/instant-navigation-testing-api.test.ts'

const { openPage, navigationRequests } = setupInstantNavigationTesting()

test.describe('instant-navigation-testing-api', () => {
  const next = createNextApp({
    source,
    setup: { files: fileRef('fixtures/default') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('renders prefetched loading shell instantly during navigation', async ({ browser }) => {
    const page = await openPage(browser, next, '/')

    await instant(page, async () => {
      await browser.locator('#link-to-target').click()

      // The loading shell appears immediately, without waiting for dynamic data
      const loadingShell = browser.locator('[data-testid="loading-shell"]')
      await loadingShell.waitFor(visible)
      await expect(loadingShell).toContainText('Loading target page...')

      // Dynamic content has not streamed in yet
      const dynamicContent = browser.locator('[data-testid="dynamic-content"]')
      expect(await dynamicContent.count()).toBe(0)
    })

    // After exiting the instant scope, dynamic content streams in. Releasing
    // the lock must resolve client-side rather than hard reloading the
    // document.
    const navigationsAtUnlock = navigationRequests.length
    const dynamicContent = browser.locator('[data-testid="dynamic-content"]')
    await dynamicContent.waitFor(visible)
    await expect(dynamicContent).toContainText('Dynamic content loaded')
    expect(navigationRequests.length).toBe(navigationsAtUnlock)
  })

  test('renders runtime-prefetched content instantly during navigation', async ({ browser }) => {
    const page = await openPage(browser, next, '/')

    await instant(page, async () => {
      await browser.locator('#link-to-runtime-prefetch').click()

      // Content that depends on search params appears immediately because
      // it was included in the runtime prefetch
      const searchParamValue = browser.locator('[data-testid="search-param-value"]')
      await searchParamValue.waitFor(visible)
      await expect(searchParamValue).toContainText('myParam: testValue')

      // The loading state for dynamic content is visible
      const innerLoading = browser.locator('[data-testid="inner-loading"]')
      await innerLoading.waitFor(visible)
      await expect(innerLoading).toContainText('Loading dynamic content...')

      // Dynamic content has not streamed in yet
      const dynamicContent = browser.locator('[data-testid="dynamic-content"]')
      expect(await dynamicContent.count()).toBe(0)
    })

    // After exiting the instant scope, dynamic content streams in
    const dynamicContent = browser.locator('[data-testid="dynamic-content"]')
    await dynamicContent.waitFor(visible)
    await expect(dynamicContent).toContainText('Dynamic content loaded')

    // Search param content remains visible
    const searchParamValue = browser.locator('[data-testid="search-param-value"]')
    await expect(searchParamValue).toContainText('myParam: testValue')
  })

  // Navigate deeper under the lock. Loading `/blocking-fallback/en` commits the
  // parent layout (which owns the only <Suspense> boundary) and the landing
  // page. `/blocking-fallback/en/s1` is a fallback route (`[scope]` has no
  // generateStaticParams) whose deeper page awaits the uncovered `scope` param
  // and reads `cookies()`. Awaiting the withheld param is what keeps the
  // segment out of the app shell (the app shell is allowed to read cookies, so
  // a cookie read alone would not park it). Navigating into it must stay
  // parked: the committed parent and landing page stay on screen, the deeper
  // page (its title and its cookie value) must not commit while the lock is
  // held, and they stream in only after release.
  test('keeps the committed layout and defers a deeper blocking segment under instant()', async ({
    browser,
  }) => {
    const page = await openPage(browser, next, '/blocking-fallback/en', {
      cookies: [{ name: 'testCookie', value: 'hello' }],
    })
    await browser.locator('[data-testid="blocking-landing"]').waitFor(visible)

    await instant(page, async () => {
      await browser.locator('#to-blocking-scope').click()

      const secret = browser.locator('[data-testid="blocking-secret"]')
      // Poll past the point where the navigation previously committed,
      // breaking early if the destination leaks so a regression fails fast.
      for (let i = 0; i < 8; i++) {
        await setTimeout(1000)
        if (await secret.count()) break
      }

      // The parent layout's Suspense already resolved on the landing page, so
      // navigating deeper does NOT re-show its fallback; React keeps the
      // previous page on screen until the blocking destination resolves. So
      // under the lock the committed parent and landing page stay put, and the
      // deeper blocking page (and its cookie read) must not commit.
      expect(await browser.locator('[data-testid="blocking-parent"]').count()).toBe(1)
      expect(await browser.locator('[data-testid="blocking-landing"]').count()).toBe(1)
      expect(await browser.locator('[data-testid="blocking-scope-title"]').count()).toBe(0)
      expect(await secret.count()).toBe(0)
    })

    // After the lock releases, the deeper page and cookie value stream in.
    const secret = browser.locator('[data-testid="blocking-secret"]')
    await secret.waitFor(visible)
    await expect(secret).toContainText('testCookie: hello')
  })

  test('renders full prefetch content instantly when prefetch={true}', async ({ browser }) => {
    const page = await openPage(browser, next, '/')

    await instant(page, async () => {
      await browser.locator('#link-to-full-prefetch').click()

      // With prefetch={true}, the dynamic content is included in the prefetch
      // response, so it appears immediately without a loading state
      const content = browser.locator('[data-testid="full-prefetch-content"]')
      await content.waitFor(visible)
      await expect(content).toContainText('Full prefetch content loaded')
    })
  })

  test('renders shell on page reload', async ({ browser }) => {
    const page = await openPage(browser, next, '/target-page')

    // Wait for the page to fully load with dynamic content
    const dynamicContent = browser.locator('[data-testid="dynamic-content"]')
    await dynamicContent.waitFor(visible)

    await instant(page, async () => {
      // Reload the page while in instant mode
      await browser.reload()

      // The loading shell appears, but dynamic content is blocked
      const loadingShell = browser.locator('[data-testid="loading-shell"]')
      await loadingShell.waitFor(visible)
      await expect(loadingShell).toContainText('Loading target page...')

      // Dynamic content has not streamed in yet
      expect(await dynamicContent.count()).toBe(0)

      // Wait for the instant-mode hydration to finish before releasing the
      // lock. This mirrors real usage, where the cookie is cleared (e.g. via
      // DevTools) after the page is interactive, so the unlock resolves
      // client-side. Releasing before hydration completes intentionally falls
      // back to a hard reload (see refreshOnInstantNavigationUnlock).
      await expect
        .poll(
          () =>
            browser.evaluate(
              () => (globalThis as { __NEXT_HYDRATED?: boolean }).__NEXT_HYDRATED === true
            ),
          { timeout: 20_000 }
        )
        .toBe(true)
    })

    // After exiting the instant scope, dynamic content streams in. Releasing
    // the lock must resolve client-side rather than hard reloading the
    // document.
    const navigationsAtUnlock = navigationRequests.length
    await dynamicContent.waitFor(visible)
    await expect(dynamicContent).toContainText('Dynamic content loaded')
    expect(navigationRequests.length).toBe(navigationsAtUnlock)
  })

  test('renders shell on MPA navigation via plain anchor', async ({ browser }) => {
    const page = await openPage(browser, next, '/')

    await instant(page, async () => {
      // Navigate using a plain anchor (triggers full page load)
      await browser.locator('#plain-link-to-target').click()

      // The loading shell appears, but dynamic content is blocked
      const loadingShell = browser.locator('[data-testid="loading-shell"]')
      await loadingShell.waitFor(visible)
      await expect(loadingShell).toContainText('Loading target page...')

      // Dynamic content has not streamed in yet
      const dynamicContent = browser.locator('[data-testid="dynamic-content"]')
      expect(await dynamicContent.count()).toBe(0)
    })

    // After exiting the instant scope, dynamic content streams in
    const dynamicContent = browser.locator('[data-testid="dynamic-content"]')
    await dynamicContent.waitFor({ state: 'visible', timeout: 10000 })
    await expect(dynamicContent).toContainText('Dynamic content loaded')
  })

  test('reload followed by MPA navigation, both block dynamic data', async ({ browser }) => {
    const page = await openPage(browser, next, '/')

    await instant(page, async () => {
      // Reload the page while in instant mode
      await browser.reload()

      // Home page should be visible (static content)
      const homeTitle = browser.locator('[data-testid="home-title"]')
      await homeTitle.waitFor(visible)

      // Navigate via plain anchor (MPA navigation)
      await browser.locator('#plain-link-to-target').click()

      // The loading shell appears, but dynamic content is blocked
      const loadingShell = browser.locator('[data-testid="loading-shell"]')
      await loadingShell.waitFor(visible)

      // Dynamic content has not streamed in yet
      const dynamicContent = browser.locator('[data-testid="dynamic-content"]')
      expect(await dynamicContent.count()).toBe(0)
    })

    // After exiting the instant scope, dynamic content streams in
    const dynamicContent = browser.locator('[data-testid="dynamic-content"]')
    await dynamicContent.waitFor(visible)
    await expect(dynamicContent).toContainText('Dynamic content loaded')
  })

  test('successive MPA navigations within instant scope', async ({ browser }) => {
    const page = await openPage(browser, next, '/')

    await instant(page, async () => {
      // First MPA navigation: reload
      await browser.reload()
      const homeTitle = browser.locator('[data-testid="home-title"]')
      await homeTitle.waitFor(visible)

      // Second MPA navigation: go to target page
      await browser.locator('#plain-link-to-target').click()

      // Static shell is visible
      const loadingShell = browser.locator('[data-testid="loading-shell"]')
      await loadingShell.waitFor(visible)

      // Dynamic content is blocked
      const dynamicContent = browser.locator('[data-testid="dynamic-content"]')
      expect(await dynamicContent.count()).toBe(0)

      // Third MPA navigation: go back to home
      await browser.back()
      await homeTitle.waitFor(visible)

      // Fourth MPA navigation: go to target page again
      await browser.locator('#plain-link-to-target').click()

      // Still shows shell, dynamic content still blocked
      await loadingShell.waitFor(visible)
      expect(await dynamicContent.count()).toBe(0)
    })

    // After exiting instant scope, dynamic content streams in
    const dynamicContent = browser.locator('[data-testid="dynamic-content"]')
    await dynamicContent.waitFor(visible)
    await expect(dynamicContent).toContainText('Dynamic content loaded')
  })
})
