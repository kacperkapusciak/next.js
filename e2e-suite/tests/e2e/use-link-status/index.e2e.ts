// Ported from test/e2e/use-link-status/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../support/live-page.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('useLinkStatus', () => {
  const next = createNextApp({ source: 'test/e2e/use-link-status/index.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should show pending state for the last link clicked when clicking multiple links in a row', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    // Click post 1 link
    await browser.locator('#post-1-link').click()

    // Quickly click post 2 link
    await browser.locator('#post-2-link').click()

    // The pending state should be shown for post 2 link
    await expect(browser.locator('#post-2-loading')).toHaveText('(Loading)')

    // Post 1 should not show loading
    expect(await browser.locator('#post-1-loading').count()).toBe(0)

    // Wait for navigation to complete and verify we end up on post 2
    await waitForIdleNetwork()
    await browser.locator('[data-testid="post-2-page"]').waitFor({ timeout: 10_000 })
  })

  test('should remove pending state after shallow routing', async ({ browser }) => {
    await openPage(browser, next, '/')

    // Click post 1 link
    await browser.locator('#post-1-link').click()

    // Verify pending state is shown
    await expect(browser.locator('#post-1-loading')).toHaveText('(Loading)')

    // Trigger shallow routing by clicking debug mode button
    await browser.locator('#enable-debug-btn').click()

    // Wait for the new render to commit to make sure that the navigation transition is interrupted
    await expect(browser.locator('[data-testid="debug-mode"]')).toHaveText('Debug Mode Enabled', {
      timeout: 3000,
    })

    // Pending state should be gone
    expect(await browser.locator('#post-1-loading').count()).toBe(0)
  })

  test('should remove pending state after browser back navigation', async ({ browser }) => {
    await openPage(browser, next, '/')

    // Click post 1 link
    await browser.locator('#post-1-link').click()

    // Wait for navigation to complete
    await waitForIdleNetwork()
    await browser.locator('[data-testid="post-1-page"]').waitFor({ timeout: 10_000 })

    // Click post 2 link
    await browser.locator('#post-2-link').click()

    // Verify pending state is shown
    await expect(browser.locator('#post-2-loading')).toHaveText('(Loading)')

    // Go back using browser back button
    await browser.back()

    // Wait for navigation and verify we're back on home
    // We should be on home because page 2 has not been fully loaded yet when we navigated back
    await waitForIdleNetwork()
    await browser.locator('[data-testid="home-link"]').waitFor({ timeout: 10_000 })

    // Pending state should be gone
    expect(await browser.locator('#post-2-loading').count()).toBe(0)
  })

  test('should show pending state when navigating to the same path', async ({ browser }) => {
    await openPage(browser, next, '/')

    // Click post 1 link
    await browser.locator('#post-1-link').click()

    // Wait for navigation to complete
    await waitForIdleNetwork()
    await browser.locator('[data-testid="post-1-page"]').waitFor({ timeout: 10_000 })

    // Click post 1 link again
    await browser.locator('#post-1-link').click()
    // Verify pending state is shown even though it's the same path
    await expect(browser.locator('#post-1-loading')).toHaveText('(Loading)')

    // Wait for navigation to complete and verify we're still on post 1
    await waitForIdleNetwork()
    await browser.locator('[data-testid="post-1-page"]').waitFor({ timeout: 10_000 })
  })

  test('should remove pending state when navigation starts by router.push', async ({ browser }) => {
    await openPage(browser, next, '/')

    // Click post 1 link
    await browser.locator('#post-1-link').click()

    // Verify pending state is shown
    await expect(browser.locator('#post-1-loading')).toHaveText('(Loading)')

    // Click router push button for post 2
    await browser.locator('#router-push-2-btn').click()

    // Pending state for post 1 should be gone
    expect(await browser.locator('#post-1-loading').count()).toBe(0)

    // Wait for navigation to complete and verify we end up on post 2
    await waitForIdleNetwork()
    await browser.locator('[data-testid="post-2-page"]').waitFor({ timeout: 10_000 })
  })

  test('should remove pending state when server action triggers a redirect', async ({
    browser,
  }) => {
    await openPage(browser, next, '/post/1')
    await waitForIdleNetwork()
    await browser.locator('[data-testid="post-1-page"]').waitFor({ timeout: 10_000 })

    // Click post 2 link
    await browser.locator('#post-2-link').click()

    // Verify pending state is shown
    await expect(browser.locator('#post-2-loading')).toHaveText('(Loading)')

    // Click server action button for home
    await browser.locator('#server-action-home-btn').click()

    // Pending state for post 2 should be gone once the server action returns a redirect
    await expect(browser.locator('#post-2-loading')).toHaveCount(0, { timeout: 3000 })

    // Wait for navigation to complete and verify we end up on home
    await waitForIdleNetwork()
    await browser.locator('[data-testid="home-link"]').waitFor({ timeout: 10_000 })
  })
})
