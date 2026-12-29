// Ported from test/e2e/app-dir/metadata-soft-nav-cache-components/metadata-soft-nav-cache-components.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

// Regression test for GitHub #95268: with Cache Components + `partialPrefetching`,
// the metadata `<title>` is permanently dropped after a client-side navigation
// to a route with dynamic `generateMetadata` whose prefetch has already settled.
// The prefetch caches the route's App Shell, whose head does not include the
// dynamic title; the subsequent navigation must replace that prefetched head
// with the full head from the dynamic response. Previously it did not, so the
// title never appeared (only a hard reload fixed it).
test.describe('metadata-soft-nav-cache-components', () => {
  if (isNextDev) {
    test('disabled in development', () => {})
    return
  }

  const next = createNextApp({
    source:
      'test/e2e/app-dir/metadata-soft-nav-cache-components/metadata-soft-nav-cache-components.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('applies dynamic metadata after navigating to an already-prefetched route', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    const act = createRouterAct(livePage(), { includeAppShellRequests: true })

    expect(await browser.evaluate(() => document.title)).toBe('Home Default')

    // Reveal the link and let its prefetch fully settle (act waits for the
    // prefetch requests to complete). This caches the route's App Shell, whose
    // head does NOT include the dynamic metadata title.
    await act(async () => {
      await browser.locator('input[data-link-accordion="/slow"]').click()
    })

    // Navigate to the now-prefetched route.
    await act(
      async () => {
        await browser.locator('a[href="/slow"]').click()
      },
      { includes: 'Slow content' }
    )

    await browser.locator('#slow-content').waitFor({ timeout: 10_000 })

    // The title must resolve to the route's own metadata, merged with the
    // layout's template — not be permanently dropped to an empty string.
    await expect
      .poll(() => browser.evaluate(() => document.title), { timeout: 3_000 })
      .toBe('Slow Page | Site')
  })

  test('does not blank a complete static title when navigating to a prefetched route with a dynamic body', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    const act = createRouterAct(livePage(), { includeAppShellRequests: true })

    expect(await browser.evaluate(() => document.title)).toBe('Home Default')

    await act(async () => {
      await browser.locator('input[data-link-accordion="/static-meta"]').click()
    })

    await act(
      async () => {
        await browser.locator('a[href="/static-meta"]').click()
      },
      { includes: 'Static meta content' }
    )

    await browser.locator('#static-meta-content').waitFor({ timeout: 10_000 })

    await expect
      .poll(() => browser.evaluate(() => document.title), { timeout: 3_000 })
      .toBe('Static Meta | Site')
  })
})
