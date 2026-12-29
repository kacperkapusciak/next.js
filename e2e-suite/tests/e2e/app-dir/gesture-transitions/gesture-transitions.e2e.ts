// Ported from test/e2e/app-dir/gesture-transitions/gesture-transitions.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

/**
 * Tests for experimental_gesturePush, which enables gesture-driven navigation
 * via React's Gesture Transitions feature.
 *
 * The test simulates a gesture by using two buttons:
 * - "Start Gesture" calls experimental_gesturePush and begins an async
 *   transition that doesn't complete until "End Gesture" is clicked
 * - "End Gesture" resolves the pending promise and triggers the canonical
 *   router.push
 *
 * This allows us to observe the intermediate gesture state before the
 * canonical navigation completes.
 */
test.describe('gesture-transitions', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/gesture-transitions/gesture-transitions.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('shows optimistic state during gesture, then canonical state after', async ({ browser }) => {
    await openPage(browser, next, '/')

    // Verify we're on the home page
    await expect(browser.locator('[data-testid="home-page"]')).toContainText('Home')

    // Click "Start Gesture" to begin the optimistic navigation
    await browser.locator('[data-testid="start-gesture"]').click()

    // The target page content should be visible (optimistic state)
    await expect(browser.locator('[data-testid="target-page"]')).toContainText('Target Page')

    // Static content should be visible
    await expect(browser.locator('[data-testid="static-content"]')).toHaveText(
      'This is static content'
    )

    // The URL should have updated to /target-page
    expect(await browser.url()).toContain('/target-page')

    // Click "End Gesture" to complete the canonical navigation
    await browser.locator('[data-testid="end-gesture"]').click()

    // After the gesture ends, we should still be on the target page
    // with the canonical state (dynamic content fully loaded)
    await expect(browser.locator('[data-testid="dynamic-content"]')).toHaveText('Dynamic content')

    // URL should still be /target-page
    expect(await browser.url()).toContain('/target-page')
  })
})
