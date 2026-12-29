// Ported from test/e2e/app-dir/interception-dynamic-single-segment/interception-dynamic-single-segment.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const expectText = (browser: Browser, selector: string, text: string) =>
  expect(browser.locator(selector)).toContainText(text, { timeout: 3000 })

test.describe('interception-dynamic-single-segment', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/interception-dynamic-single-segment/interception-dynamic-single-segment.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should intercept from nested route to deeper nested route with (.) modifier', async ({
    browser,
  }) => {
    // This test covers the bug fix for same-level (.) interception
    // where navigation from a nested route (e.g., /groups/123) to a deeper route
    // (e.g., /groups/123/new) should trigger the modal interception.
    //
    // The bug was that the regex pattern used [^/]+ which only matched single segments,
    // so interception failed when the source route had multiple segments like /groups/123
    await openPage(browser, next, '/groups/123')

    // Verify we're on the group page
    await expectText(browser, 'body', 'Group 123')
    await expectText(browser, 'body', 'New Item')

    // Navigate from /groups/123 to /groups/123/new
    // This should trigger the modal interception
    await browser.locator('#new-link').click()
    await expectText(browser, '#modal', 'Modal: New item for group 123')

    // The children should still show the group page
    await expectText(browser, '#children', 'Group 123')

    // Refresh to verify the full page renders (not intercepted)
    await browser.reload()
    await expectText(browser, '#children', 'New item for group 123')
  })

  test('should intercept from deeply nested route (4 segments) with (.) modifier', async ({
    browser,
  }) => {
    // This test covers deeply nested routes with multiple dynamic segments
    // Source: /org/acme/team/engineering (4 segments, 2 dynamic)
    // Target: /org/acme/team/engineering/settings (5 segments)
    //
    // This ensures the regex fix (.+) handles very deep nesting correctly
    await openPage(browser, next, '/org/acme/team/engineering')

    // Verify we're on the team page
    await expectText(browser, 'body', 'Team engineering in Org acme')
    await expectText(browser, 'body', 'Settings')

    // Navigate from /org/acme/team/engineering to /org/acme/team/engineering/settings
    // This should trigger the modal interception
    await browser.locator('#settings-link').click()
    await expectText(browser, '#modal', 'Modal: Settings for Team engineering in Org acme')

    // The children should still show the team page
    await expectText(browser, '#children', 'Team engineering in Org acme')

    // Refresh to verify the full page renders (not intercepted)
    await browser.reload()
    await expectText(browser, '#children', 'Settings for Team engineering in Org acme')
  })

  test('should intercept with programmatic navigation using router.push', async ({ browser }) => {
    // Test that interception works with programmatic navigation, not just Link clicks
    // This ensures the NEXT_URL header is set correctly in all navigation scenarios
    await openPage(browser, next, '/groups/123')

    // Verify we're on the group page
    await expectText(browser, 'body', 'Group 123')

    // Use router.push to navigate programmatically
    await browser.evaluate('window.next.router.push("/groups/123/new")')

    // Should trigger the modal interception
    await expectText(browser, '#modal', 'Modal: New item for group')

    // The children should still show the group page
    await expectText(browser, '#children', 'Group 123')
  })

  test('should intercept from nested route with query parameters', async ({ browser }) => {
    // Test that interception works when the source route has query parameters
    // The query params should not interfere with route matching
    await openPage(browser, next, '/groups/123?tab=settings&view=grid')

    // Verify we're on the group page with query params
    await expectText(browser, 'body', 'Group 123')
    await expectText(browser, 'body', 'New Item')

    // Navigate to /groups/123/new (query params in source shouldn't affect interception)
    await browser.locator('#new-link').click()
    await expectText(browser, '#modal', 'Modal: New item for group')

    // The children should still show the group page
    await expectText(browser, '#children', 'Group 123')
  })

  test('should intercept with consecutive dynamic segments', async ({ browser }) => {
    // Test that interception works with consecutive dynamic segments [a]/[b]/[c]
    // This is an edge case where there are no static segments between dynamics
    // Source: /x/y/z (3 consecutive dynamic segments)
    // Target: /x/y/z/item
    await openPage(browser, next, '/x/y/z')

    // Verify we're on the consecutive dynamic page
    await expectText(browser, 'body', 'Path: x/y/z')
    await expectText(browser, 'body', 'View Item')

    // Navigate to /x/y/z/item
    await browser.locator('#item-link').click()
    await expectText(browser, '#modal', 'Modal: Item for path x/y/z')

    // The children should still show the consecutive page
    await expectText(browser, '#children', 'Path: x/y/z')

    // Refresh to verify the full page renders (not intercepted)
    await browser.reload()
    await expectText(browser, '#children', 'Item for path: x/y/z')
  })

  test('should intercept with purely static multi-segment paths', async ({ browser }) => {
    // Test that interception works with static (non-dynamic) multi-segment paths
    // This ensures the fix doesn't break static route interception
    // Source: /admin/dashboard/users (3 static segments)
    // Target: /admin/dashboard/users/new (4 static segments)
    await openPage(browser, next, '/admin/dashboard/users')

    // Verify we're on the users page
    await expectText(browser, 'body', 'Admin Dashboard - Users')
    await expectText(browser, 'body', 'New User')

    // Navigate to /admin/dashboard/users/new
    await browser.locator('#new-user-link').click()
    await expectText(browser, '#modal', 'Modal: New User Form')

    // The children should still show the users page
    await expectText(browser, '#children', 'Admin Dashboard - Users')

    // Refresh to verify the full page renders (not intercepted)
    await browser.reload()
    await expectText(browser, '#children', 'New User Form')
  })

  test.describe('nested navigation - descendants of intercepting route', () => {
    // These tests verify the key bug fix: the regex pattern now matches
    // all descendants of the intercepting route level, not just the exact level.
    // Previously, navigation FROM a nested route (e.g., /groups/123/nested) would
    // fail to trigger interception. Now it should work from any depth.
    // NOTE: These are conceptual tests - actual nested pages would need to be created
    // in the app directory structure to fully test this behavior in a real app.

    test('should intercept when navigating from a child route using back navigation', async ({
      browser,
    }) => {
      // Start at /groups/123, navigate to /groups/123/new (intercepted),
      // then navigate away and back
      await openPage(browser, next, '/groups/123')
      await expectText(browser, 'body', 'Group 123')

      // First navigation - should intercept
      await browser.locator('#new-link').click()
      await expectText(browser, '#modal', 'Modal: New item for group')

      // Navigate back
      await browser.back()
      await expectText(browser, 'body', 'Group 123')

      // Navigate forward again - should still intercept
      await browser.forward()
      await expectText(browser, '#modal', 'Modal: New item for group')
    })

    test('should intercept multiple times from the same route', async ({ browser }) => {
      // Test that interception works consistently on repeated navigation
      await openPage(browser, next, '/groups/456')

      for (let i = 0; i < 3; i++) {
        await browser.locator('#new-link').click()
        await expectText(browser, '#modal', 'Modal: New item for group 456')

        // Go back to test again
        await browser.back()
        await expectText(browser, 'body', 'Group 456')
      }
    })

    test('should intercept when navigating between different dynamic segments', async ({
      browser,
    }) => {
      // Test interception works across different dynamic route values
      // First group
      await openPage(browser, next, '/groups/100')

      await browser.locator('#new-link').click()
      await expectText(browser, '#modal', 'Modal: New item for group 100')

      // Second group - a fresh page load, as `next.browser()` replaces the page
      await openPage(browser, next, '/groups/200')
      await expectText(browser, 'body', 'Group 200')

      // Intercept from second group - should still work
      await browser.locator('#new-link').click()
      await expectText(browser, '#modal', 'Modal: New item for group 200')
    })
  })
})
