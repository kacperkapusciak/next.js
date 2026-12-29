// Ported from test/e2e/app-dir/partial-prefetching-config/partial-prefetching-config.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'

test.describe('partial prefetching config', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/partial-prefetching-config/partial-prefetching-config.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('is skipped', () => {})
    return
  }

  test('does not prefetch dynamic data, even when <Link prefetch={true}>', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Reveal the link to trigger its prefetch. The Link has prefetch={true},
    // and the target page has no per-segment config, so the behavior is
    // determined by the global Next.js config. Because Partial Prefetching is
    // enabled, the prefetch should include static content, but NOT
    // dynamic data.
    await act(async () => {
      await browser.locator('input[data-link-accordion="/target-page"]').click()
    }, [{ includes: 'Static content' }, { includes: 'Dynamic content', block: 'reject' }])
  })

  test('re-fetches dynamic content on navigation after an initial HTML load', async ({
    browser,
  }) => {
    let act!: RouterAct
    // Start directly at /target-page (a full HTML load, not a client-side
    // navigation). The connection()-gated dynamic content renders once during
    // this load; the resolved value is what gets seeded into the client cache.
    await openPage(browser, next, '/target-page', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Wait for the dynamic content to stream in from the initial HTML load.
    const dynamicContent = browser.locator('#dynamic-content').first()
    await dynamicContent.waitFor({ timeout: 5_000 })
    await expect(dynamicContent).toContainText('Dynamic content', { timeout: 3_000 })
    const firstValue = await dynamicContent.textContent()

    // Navigate to home via the always-present (prefetch=false) layout link.
    await browser.locator('a[href="/"]').click()
    const heading = browser.locator('h1').first()
    await heading.waitFor({ timeout: 5_000 })
    await expect(heading).toHaveText('Home', { timeout: 3_000 })

    // Reveal the link (prefetch={true}) and navigate back to /target-page.
    // With Partial Prefetching the prefetch must not include dynamic data, so
    // the navigation has to issue a request that re-renders the
    // connection()-gated content rather than serving it stale from the bfcache.
    await act(
      async () => {
        await browser.locator('input[data-link-accordion="/target-page"]').click()
        await browser.locator('a[href="/target-page"]').click()
      },
      { includes: 'Dynamic content' }
    )

    await dynamicContent.waitFor({ timeout: 5_000 })
    const secondValue = await dynamicContent.textContent()

    // connection() means "always run per request", so the value must change.
    // If it's unchanged, the stale dynamic data from the initial HTML load was
    // incorrectly served from the bfcache via the Full prefetch's upgrade.
    expect(secondValue).not.toBe(firstValue)
  })
})
