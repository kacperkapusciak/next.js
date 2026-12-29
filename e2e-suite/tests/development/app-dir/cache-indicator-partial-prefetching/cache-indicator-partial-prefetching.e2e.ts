// Ported from test/development/app-dir/cache-indicator-partial-prefetching/cache-indicator-partial-prefetching.test.ts
// Sandbox: fresh
import { setTimeout as waitFor } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const coldCacheBadge = '[data-cold-cache-badge]'

// Partial prefetching is enabled here (and Cache Components), so a client
// navigation to a route with `export const prefetch = 'partial'` reveals
// the runtime shell. Caches that resolve in the runtime stage are part of the
// shell for that navigation, so a cold cache must show the Cold cache badge.
test.describe('cache-indicator-partial-prefetching', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/cache-indicator-partial-prefetching/cache-indicator-partial-prefetching.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('cache after session data triggers cold cache indicator', async ({ browser }) => {
    await openPage(browser, next, '/')

    // Cold navigation: a cold cache in the shell shows the badge.
    await browser.locator('a[href="/cookies"]').click()
    await browser.locator('#cookies').first().waitFor({ timeout: 5000 })
    await expect(browser.locator(coldCacheBadge)).toBeVisible({ timeout: 3000 })

    // Navigate to the static home (a fresh render clears the badge), then wait
    // for the background fill to settle so the next navigation is a warm hit.
    await browser.locator('a[href="/"]').click()
    await expect(browser.locator(coldCacheBadge)).toBeHidden({ timeout: 3000 })
    await waitFor(2000)

    // Warm navigation: no badge. An absence can't be retried on, so wait out the
    // replay window, then assert it never appeared.
    await browser.locator('a[href="/cookies"]').click()
    await browser.locator('#cookies').first().waitFor({ timeout: 5000 })
    await waitFor(500)
    expect(await browser.locator(coldCacheBadge).isVisible()).toBe(false)
  })

  test.describe('cache after link data', () => {
    test('does not trigger cold cache indicator without prefetch={true}', async ({ browser }) => {
      await openPage(browser, next, '/')

      await browser.locator('a[href="/params/prefetch-auto"]').click()
      await browser.locator('#params').first().waitFor({ timeout: 5000 })

      await waitFor(500)
      expect(await browser.locator(coldCacheBadge).isVisible()).toBe(false)
    })

    test(
      'triggers cold cache indicator with prefetch={true}',
      { fail: 'TODO(app-shells): simulate `prefetch={true}` behavior' },
      async ({ browser }) => {
        await openPage(browser, next, '/')

        // Cold navigation: a cold cache in the shell shows the badge.
        await browser.locator('a[href="/params/prefetch-true"]').click()
        await browser.locator('#params').first().waitFor({ timeout: 5000 })
        await expect(browser.locator(coldCacheBadge)).toBeVisible({ timeout: 3000 })

        // Navigate to the static home (a fresh render clears the badge), then wait
        // for the background fill to settle so the next navigation is a warm hit.
        await browser.locator('a[href="/"]').click()
        await expect(browser.locator(coldCacheBadge)).toBeHidden({ timeout: 3000 })
        await waitFor(2000)

        // Warm navigation: no badge. An absence can't be retried on, so wait out the
        // replay window, then assert it never appeared.
        await browser.locator('a[href="/params/prefetch-true"]').click()
        await browser.locator('#params').first().waitFor({ timeout: 5000 })
        await waitFor(500)
        expect(await browser.locator(coldCacheBadge).isVisible()).toBe(false)
      }
    )
  })

  test('shows the Cold cache badge on a cold runtime-prefetch navigation to a private-cache route, not on a warm one', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    // Cold navigation: a cold cache in the shell shows the badge.
    await browser.locator('a[href="/private"]').click()
    await browser.locator('#private').first().waitFor({ timeout: 5000 })
    await expect(browser.locator(coldCacheBadge)).toBeVisible({ timeout: 3000 })

    // Navigate to the static home (a fresh render clears the badge), then wait
    // for the background fill to settle so the next navigation is a warm hit.
    await browser.locator('a[href="/"]').click()
    await expect(browser.locator(coldCacheBadge)).toBeHidden({ timeout: 3000 })
    await waitFor(2000)

    // Warm navigation: no badge. An absence can't be retried on, so wait out the
    // replay window, then assert it never appeared.
    await browser.locator('a[href="/private"]').click()
    await browser.locator('#private').first().waitFor({ timeout: 5000 })
    await waitFor(500)
    expect(await browser.locator(coldCacheBadge).isVisible()).toBe(false)
  })
})
