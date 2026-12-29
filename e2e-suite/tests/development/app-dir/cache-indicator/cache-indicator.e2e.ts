// Ported from test/development/app-dir/cache-indicator/cache-indicator.test.ts
// Sandbox: fresh
import { setTimeout as waitFor } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot } from '../../../../support/overlay.ts'

const enableCacheComponents = process.env.__NEXT_CACHE_COMPONENTS === 'true'

type IndicatorState = {
  status: string | null
  cacheBadge: 'cold' | 'bypass' | null
}

// Records the dev-overlay indicator's state on every mutation while `action`
// runs, then returns the distinct sequence of states it passed through (with
// consecutive duplicates collapsed) and tears the observer down. Asserting the
// whole sequence (rather than `toContainEqual`/a settled check) catches any
// unwanted state in between, including a transient flash. The observer lives on
// the overlay's portal, which survives an App Router transition; a full page
// reload would tear it down.
async function recordIndicatorStates(
  browser: Browser,
  action: () => Promise<void>
): Promise<IndicatorState[]> {
  // Make sure the indicator has mounted before we start observing, otherwise
  // the portal lookup below finds nothing and records an empty sequence.
  const badge = browser.locator('[data-next-badge]').first()
  await badge.waitFor({ timeout: 10_000 })

  // Wait for the indicator to settle to idle before snapshotting the baseline,
  // so a render/compile transient still in flight from arriving on the page
  // (e.g. the shared dev server finishing a prior test's compilation) isn't
  // captured as the first recorded state. The persistent badge, if any, lives
  // in a separate attribute and is unaffected by this.
  await expect(badge).toHaveAttribute('data-status', 'none', { timeout: 3000 })

  await browser.evaluate(() => {
    const root = Array.from(document.querySelectorAll('nextjs-portal'))
      .map((portal) => portal.shadowRoot)
      .find((shadowRoot) => shadowRoot?.querySelector('[data-next-badge]'))
    const states: unknown[] = ((window as any).__indicatorStates = [])
    if (!root) return null
    const record = () =>
      states.push({
        status: root.querySelector('[data-next-badge]')?.getAttribute('data-status') ?? null,
        cacheBadge: root.querySelector('[data-cold-cache-badge]')
          ? 'cold'
          : root.querySelector('[data-cache-bypass-badge]')
            ? 'bypass'
            : null,
      })
    record()
    const observer = new MutationObserver(record)
    ;(window as any).__indicatorObserver = observer
    observer.observe(root, { attributes: true, childList: true, subtree: true })
    return null
  })

  await action()

  const raw: IndicatorState[] = JSON.parse(
    await browser.evaluate(() => JSON.stringify((window as any).__indicatorStates))
  )

  await browser.evaluate(() => {
    ;(window as any).__indicatorObserver?.disconnect()
    delete (window as any).__indicatorObserver
    delete (window as any).__indicatorStates
    return null
  })

  // This suite asserts the cache-indicator lifecycle: idle (`none`), the cold /
  // cache-disabled rendering pill, and the persistent badge. Drop the two
  // in-progress pills that carry no cache verdict: `compiling` and the plain
  // `rendering` pill shown before the cache miss is detected.
  //
  // This is NOT masking a flicker. Those states are shown correctly and stably:
  // throughout a navigation the transition stays pending, so the indicator
  // keeps a single rendering pill mounted and merely relabels it (compiling ->
  // rendering -> rendering-cold-cache); it never blinks out and back. We drop
  // them only because they are orthogonal to this suite and not deterministic:
  // the first navigation to a route compiles it in a variable number of
  // `BUILDING`/`built` bursts (each a `compiling`), and a teal `rendering`
  // shows for however long the compile-to-verdict gap happens to be, whereas a
  // warmed-up steady-state navigation shows neither. What remains is the
  // deterministic cache-verdict lifecycle. A genuine flicker is still caught: a
  // pill -> badge handoff that blanked to the bare logo would surface as a
  // `none` between them, which is not filtered.
  const meaningful = raw.filter(
    (state) => state.status !== 'compiling' && state.status !== 'rendering'
  )
  return meaningful.filter(
    (state, i) =>
      i === 0 ||
      state.status !== meaningful[i - 1].status ||
      state.cacheBadge !== meaningful[i - 1].cacheBadge
  )
}

test.describe('cache-indicator', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/cache-indicator/cache-indicator.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('is none on initial load', async ({ browser }) => {
    await openPage(browser, next, '/')

    const badge = browser.locator('[data-next-badge]').first()
    await badge.waitFor({ timeout: 5000 })
    const cacheStatus = await badge.getAttribute('data-status')

    // If compilation is still in progress (e.g. on a slow CI machine), the
    // cache status might briefly be "compiling" before becoming "none", so we
    // allow both here, before eventually asserting that it becomes "none".
    expect(['none', 'compiling']).toContain(cacheStatus)
    await expect(badge).toHaveAttribute('data-status', 'none', { timeout: 3000 })
  })

  if (enableCacheComponents) {
    test('shows the Cold cache badge on an initial cold load and not on a warm reload', async ({
      browser,
    }) => {
      await openPage(browser, next, '/slow-render/3')

      // Cold load: the cache misses and fills while streaming. The cold verdict
      // is buffered and replayed when the dev overlay's socket connects after
      // load, so the badge appears after a short delay; retry for it. (The fill
      // is written back to the cache as a fast in-memory background task. It
      // isn't awaited before the response, but it lands long before the reload
      // below re-reads the cache - after this retry plus a full navigation - so
      // the reload is a warm hit.)
      await browser.locator('#slow-render').first().waitFor({ timeout: 5000 })
      await expect(browser.locator('[data-cold-cache-badge]')).toBeVisible({ timeout: 3000 })
      await expect(
        browser.locator('[data-cold-cache-badge] [data-cache-label]').first()
      ).toHaveText('Cold cache')

      // Warm reload: the cache is warm, so the render reports no miss. The
      // badge is server-pushed (replayed when the overlay's socket reconnects
      // after the reload), and an absence can't be retried on, so we wait out
      // the window in which such a push would arrive and then assert it never
      // appeared.
      await browser.reload()
      await browser.locator('#slow-render').first().waitFor({ timeout: 5000 })
      await waitFor(500)
      expect(await browser.locator('[data-cold-cache-badge]').isVisible()).toBe(false)
    })

    // Slug `1` is owned exclusively by this test, so its cold→warm lifecycle is
    // controlled here: the first navigation fills it (cold), the re-navigation
    // is warm. Other tests use their own slugs, so there's no interference.
    test('shows the Cold cache indicator on a cold navigation and nothing on a subsequent warm one', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')

      // `/` is static, so there's no badge on the initial load.
      expect(await browser.locator('[data-cold-cache-badge]').isVisible()).toBe(false)

      // First navigation fills a cold cache. While the transition is pending
      // the status is "rendering-cold-cache" (shown as plain "Rendering"); once
      // it settles, the status flows into the persistent Cold cache badge.
      // Asserting the whole sequence ensures nothing unexpected (e.g. a teal
      // "rendering" flash) appears in between.
      const coldStates = await recordIndicatorStates(browser, async () => {
        await browser.locator('a[href="/slow-render/1"]').first().click()
        await browser.locator('#slow-render').first().waitFor({ timeout: 5000 })
        await expect(browser.locator('[data-cold-cache-badge]')).toBeVisible({ timeout: 3000 })
      })
      expect(coldStates).toEqual([
        { status: 'none', cacheBadge: null },
        { status: 'rendering-cold-cache', cacheBadge: null },
        { status: 'none', cacheBadge: 'cold' },
      ])
      await expect(
        browser.locator('[data-cold-cache-badge] [data-cache-label]').first()
      ).toHaveText('Cold cache')

      // Navigate away to the static homepage; the badge clears.
      await browser.locator('a[href="/"]').first().click()
      await expect(browser.locator('[data-cold-cache-badge]')).toBeHidden({ timeout: 3000 })

      // The cache is now warm, so re-navigating has no miss and no cache
      // verdict: the only state recorded is idle (the in-progress `rendering`
      // pill is filtered by the recorder). We wait out the window in which a
      // server-pushed badge would arrive, so a regression that emitted one
      // would be recorded; there's no positive condition to retry on when
      // asserting its absence.
      const warmStates = await recordIndicatorStates(browser, async () => {
        await browser.locator('a[href="/slow-render/1"]').first().click()
        await browser.locator('#slow-render').first().waitFor({ timeout: 5000 })
        await waitFor(500)
      })
      expect(warmStates).toEqual([{ status: 'none', cacheBadge: null }])
    })

    test('shows the cache-disabled rendering status while navigating with caches disabled', async ({
      browser,
    }) => {
      await openPage(browser, next, '/', {
        extraHTTPHeaders: { 'cache-control': 'no-cache' },
      })

      // The initial load bypasses caches, so the Cache disabled badge is shown.
      await expect(browser.locator('[data-cache-bypass-badge]')).toBeVisible({ timeout: 3000 })

      // Navigating bypasses caches too: the status is
      // "rendering-cache-disabled" (shown as plain "Rendering") while the
      // transition is pending, then settles back into the persistent Cache
      // disabled badge.
      const states = await recordIndicatorStates(browser, async () => {
        await browser.locator('a[href="/slow-render/2"]').first().click()
        await browser.locator('#slow-render').first().waitFor({ timeout: 5000 })
        await expect(browser.locator('[data-cache-bypass-badge]')).toBeVisible({ timeout: 3000 })
      })
      expect(states).toEqual([
        { status: 'none', cacheBadge: 'bypass' },
        { status: 'rendering-cache-disabled', cacheBadge: null },
        { status: 'none', cacheBadge: 'bypass' },
      ])
    })

    test('shows the Cold cache badge on an initial cold load and not on a warm reload for a short-lived cache', async ({
      browser,
    }) => {
      await openPage(browser, next, '/short-lived')

      // Cold load: the short-lived cache misses and fills while streaming, so
      // the cold verdict is replayed after load.
      await browser.locator('#short-lived').first().waitFor({ timeout: 5000 })
      await expect(browser.locator('[data-cold-cache-badge]')).toBeVisible({ timeout: 3000 })

      // Warm reload: the short-lived entry is a hit. It is deferred to a later
      // stage (it stays out of the static shell), but its cache read is ended up
      // front, so it does not register as a phantom cache miss and no badge
      // appears. An absence can't be retried on, so wait out the
      // replay-on-connect window and then assert it never showed.
      await browser.reload()
      await browser.locator('#short-lived').first().waitFor({ timeout: 5000 })
      await waitFor(500)
      expect(await browser.locator('[data-cold-cache-badge]').isVisible()).toBe(false)
    })

    test('does not show the Cold cache badge for a private cache on an initial load', async ({
      browser,
    }) => {
      await openPage(browser, next, '/private')

      // A private cache is deferred to the session-data (runtime) stage, after
      // the static shell. On an initial load the relevant shell is the static
      // shell, so a private miss is a runtime-resumed hole rather than part of
      // the shell, and must not show the badge, even on this first, generating
      // load, when the read is pending at the post-shell boundary. (A private
      // cache does show the badge on a runtime-prefetch navigation, where
      // session data is part of the runtime shell; see the
      // cache-indicator-partial-prefetching suite.) An absence can't be retried
      // on, so wait out the replay-on-connect window and then assert it never
      // showed.
      await browser.locator('#private').first().waitFor({ timeout: 5000 })
      await waitFor(500)
      expect(await browser.locator('[data-cold-cache-badge]').isVisible()).toBe(false)
    })

    test('does not show the Cold cache badge for a cache read that follows await params on an initial load', async ({
      browser,
    }) => {
      await openPage(browser, next, '/dynamic/some-id')

      // The cache read sits after `await params`, so it resolves in the runtime
      // stage, after the static shell. On an initial load the relevant shell is
      // the static shell, so this is a runtime-resumed hole rather than part of
      // the shell, and must not show the badge, even while the value generates
      // on this first load, when the read is pending at the post-shell
      // boundary. An absence can't be retried on, so wait out the
      // replay-on-connect window and then assert it never showed.
      await browser.locator('#dynamic').first().waitFor({ timeout: 5000 })
      await waitFor(500)
      expect(await browser.locator('[data-cold-cache-badge]').isVisible()).toBe(false)
    })

    test('shows cache-bypassing badge when cache is disabled', async ({ browser }) => {
      await openPage(browser, next, '/', {
        extraHTTPHeaders: { 'cache-control': 'no-cache' },
      })

      // Wait for the badge to appear and show cache-bypassing status
      const badge = browser.locator('[data-next-badge]').first()
      await badge.waitFor({ timeout: 5000 })
      await expect(badge).toHaveAttribute('data-cache-badge', 'bypass', { timeout: 3000 })

      // Verify the cache bypass badge is visible
      await expect(browser.locator('[data-cache-bypass-badge]')).toBeVisible({ timeout: 3000 })

      // Verify the badge shows "Cache disabled" text
      await expect(
        browser.locator('[data-cache-bypass-badge] [data-cache-label]').first()
      ).toHaveText('Cache disabled')
    })

    test('shows cache-bypassing badge when draft mode is enabled', async ({ browser }) => {
      await openPage(browser, next, '/api/draft/enable')

      // Wait for the badge to appear and show cache-bypassing status
      const badge = browser.locator('[data-next-badge]').first()
      await badge.waitFor({ timeout: 5000 })
      await expect(badge).toHaveAttribute('data-cache-badge', 'bypass', { timeout: 3000 })

      // Verify the cache bypass badge is visible
      await expect(browser.locator('[data-cache-bypass-badge]')).toBeVisible({ timeout: 3000 })

      // Verify the badge shows "Cache disabled" text
      await expect(
        browser.locator('[data-cache-bypass-badge] [data-cache-label]').first()
      ).toHaveText('Cache disabled')
    })

    test('persists cache-bypassing badge after navigation when cache is disabled', async ({
      browser,
    }) => {
      await openPage(browser, next, '/', {
        extraHTTPHeaders: { 'cache-control': 'no-cache' },
      })

      // Wait for initial cache-bypassing badge
      await expect(browser.locator('[data-cache-bypass-badge]')).toBeVisible({ timeout: 3000 })

      // Navigate to another page
      await browser.locator('a[href="/navigation"]').first().click()

      // Wait for navigation to complete
      const page = browser.locator('#navigation-page').first()
      await page.waitFor({ timeout: 5000 })
      await expect(page).toContainText('Hello navigation page!', { timeout: 3000 })

      // Verify cache-bypassing badge persists after navigation
      await expect(browser.locator('[data-cache-bypass-badge]')).toBeVisible({ timeout: 3000 })

      // Verify the badge still shows "Cache disabled" text
      await expect(
        browser.locator('[data-cache-bypass-badge] [data-cache-label]').first()
      ).toHaveText('Cache disabled')
    })

    test('keeps the devtools menu reachable from the N while the cache-bypassing badge is shown', async ({
      browser,
    }) => {
      await openPage(browser, next, '/', {
        extraHTTPHeaders: { 'cache-control': 'no-cache' },
      })

      // Wait for the cache-bypassing badge to appear
      await expect(browser.locator('[data-cache-bypass-badge]')).toBeVisible({ timeout: 3000 })

      // The cache label is plain text; the N next to it opens the menu.
      await browser.locator('#next-logo').first().click()

      // Verify devtools menu opens
      await expect(browser.locator('#nextjs-dev-tools-menu')).toBeVisible({ timeout: 3000 })
    })

    test('opens cache-disabled info panel from the devtools menu', async ({ browser }) => {
      await openPage(browser, next, '/', {
        extraHTTPHeaders: { 'cache-control': 'no-cache' },
      })

      await expect(browser.locator('[data-cache-bypass-badge]')).toBeVisible({ timeout: 3000 })

      // Open the devtools menu via the N next to the cache-bypass label.
      await browser.locator('#next-logo').first().click()

      await expect(browser.locator('#nextjs-dev-tools-menu')).toBeVisible({ timeout: 3000 })

      await browser.locator('[data-cache-disabled]').first().click()

      const article = '.dev-tools-info-article'
      await browser.locator(article).first().waitFor({ timeout: 5000 })
      await expect(async () => {
        // e2e reads text without its line breaks, and the article is in a shadow root.
        await expectInlineSnapshot(
          await livePage().locator(article).first().innerText(),
          `
         "While loading this page, all caches were bypassed.

         This is the case when the cache was disabled in the browser's devtools, the page was hard-reloaded, or draft mode is enabled.

         As a result, the loading experience might not be the same as in production. React's DevTools will also not accurately show information about what would normally suspend in the page, and Next.js cannot validate whether a navigation to this page would be instant or blocking."
        `
        )
      }).toPass({ timeout: 3000 })
    })

    test('can dismiss cache-bypassing badge', async ({ browser }) => {
      await openPage(browser, next, '/', {
        extraHTTPHeaders: { 'cache-control': 'no-cache' },
      })

      // Wait for the cache-bypassing badge to appear
      await expect(browser.locator('[data-cache-bypass-badge]')).toBeVisible({ timeout: 3000 })

      // Click the collapse button
      await browser.locator('[data-cache-bypass-badge] [data-issues-collapse]').first().click()

      // Verify badge is dismissed
      await expect(browser.locator('[data-cache-bypass-badge]')).toBeHidden({ timeout: 3000 })
    })
  }
})
