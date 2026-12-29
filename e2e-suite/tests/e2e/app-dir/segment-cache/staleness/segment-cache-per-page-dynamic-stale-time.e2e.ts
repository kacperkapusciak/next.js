// Ported from test/e2e/app-dir/segment-cache/staleness/segment-cache-per-page-dynamic-stale-time.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { createNextApp } from '../../../../../support/next-app.ts'
import { livePage } from '../../../../../support/live-page.ts'
import { openPage } from '../../../../../support/open.ts'
import { element } from '../../element.util.ts'

test.describe(
  'segment cache (per-page dynamic stale time)',
  { skip: 'Disabled because too flaky' },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/app-dir/segment-cache/staleness/segment-cache-per-page-dynamic-stale-time.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    async function startBrowserWithFakeClock(browser: Browser, url: string) {
      const startDate = Date.now()

      await browser.clock.install()
      await browser.clock.setFixedTime(startDate)
      await openPage(browser, next, url)

      const act = createRouterAct(livePage())

      return { act, startDate }
    }

    test('reuses dynamic data within the per-page stale time window', async ({ browser }) => {
      const { act, startDate } = await startBrowserWithFakeClock(browser, '/per-page-config')

      // Navigate to the dynamic page with unstable_dynamicStaleTime = 60
      await act(
        async () => {
          const toggle = await element(
            browser,
            'input[data-link-accordion="/per-page-config/dynamic-stale-60"]'
          )
          await toggle.click()
          const link = await element(browser, 'a[href="/per-page-config/dynamic-stale-60"]')
          await link.click()
        },
        {
          includes: 'Dynamic content (stale time 60s)',
        }
      )
      await expect(await element(browser, '#dynamic-stale-60-content')).toHaveText(
        'Dynamic content (stale time 60s)'
      )

      // Go back to the starting page
      await browser.back()

      // Advance to 59 seconds. The per-page stale time is 60s (which overrides
      // the global staleTimes.dynamic of 30s), so the data should still be fresh.
      await browser.clock.setFixedTime(startDate + 59 * 1000)

      await act(async () => {
        const link = await element(browser, 'a[href="/per-page-config/dynamic-stale-60"]')
        await link.click()
        await expect(await element(browser, '#dynamic-stale-60-content')).toHaveText(
          'Dynamic content (stale time 60s)'
        )
      }, 'no-requests')

      // Go back again
      await browser.back()

      // Advance to 60 seconds. The data is now stale, so a new request
      // should be made.
      await browser.clock.setFixedTime(startDate + 60 * 1000)

      await act(
        async () => {
          const link = await element(browser, 'a[href="/per-page-config/dynamic-stale-60"]')
          await link.click()
        },
        { includes: 'Dynamic content (stale time 60s)' }
      )
      await expect(await element(browser, '#dynamic-stale-60-content')).toHaveText(
        'Dynamic content (stale time 60s)'
      )
    })

    test('back/forward navigation always reuses BFCache regardless of stale time', async ({
      browser,
    }) => {
      const { act, startDate } = await startBrowserWithFakeClock(browser, '/per-page-config')

      // Navigate to the dynamic page with unstable_dynamicStaleTime = 60
      await act(
        async () => {
          const toggle = await element(
            browser,
            'input[data-link-accordion="/per-page-config/dynamic-stale-60"]'
          )
          await toggle.click()
          const link = await element(browser, 'a[href="/per-page-config/dynamic-stale-60"]')
          await link.click()
        },
        {
          includes: 'Dynamic content (stale time 60s)',
        }
      )
      await expect(await element(browser, '#dynamic-stale-60-content')).toHaveText(
        'Dynamic content (stale time 60s)'
      )

      // Go back to the starting page
      await browser.back()

      // Advance time well past the 60s stale time
      await browser.clock.setFixedTime(startDate + 120 * 1000)

      // Use browser.forward() to go forward. Back/forward navigation should
      // always reuse the BFCache, regardless of stale time.
      await act(async () => {
        await browser.forward()
        await expect(await element(browser, '#dynamic-stale-60-content')).toHaveText(
          'Dynamic content (stale time 60s)'
        )
      }, 'no-requests')
    })

    test('two dynamic pages with different stale times behave independently', async ({
      browser,
    }) => {
      const { act, startDate } = await startBrowserWithFakeClock(browser, '/per-page-config')

      // Navigate to the dynamic page with unstable_dynamicStaleTime = 60
      await act(
        async () => {
          const toggle = await element(
            browser,
            'input[data-link-accordion="/per-page-config/dynamic-stale-60"]'
          )
          await toggle.click()
          const link = await element(browser, 'a[href="/per-page-config/dynamic-stale-60"]')
          await link.click()
        },
        {
          includes: 'Dynamic content (stale time 60s)',
        }
      )
      await expect(await element(browser, '#dynamic-stale-60-content')).toHaveText(
        'Dynamic content (stale time 60s)'
      )

      // Go back to the starting page
      await browser.back()

      // Navigate to the dynamic page with unstable_dynamicStaleTime = 10
      await act(
        async () => {
          const toggle = await element(
            browser,
            'input[data-link-accordion="/per-page-config/dynamic-stale-10"]'
          )
          await toggle.click()
          const link = await element(browser, 'a[href="/per-page-config/dynamic-stale-10"]')
          await link.click()
        },
        {
          includes: 'Dynamic content (stale time 10s)',
        }
      )
      await expect(await element(browser, '#dynamic-stale-10-content')).toHaveText(
        'Dynamic content (stale time 10s)'
      )

      // Go back to the starting page
      await browser.back()

      // Advance to 11 seconds. The 10s page should be stale, but the 60s page
      // should still be fresh.
      await browser.clock.setFixedTime(startDate + 11 * 1000)

      // Navigate to the 10s page — should be stale, triggering a new request
      await act(
        async () => {
          const link = await element(browser, 'a[href="/per-page-config/dynamic-stale-10"]')
          await link.click()
        },
        { includes: 'Dynamic content (stale time 10s)' }
      )
      await expect(await element(browser, '#dynamic-stale-10-content')).toHaveText(
        'Dynamic content (stale time 10s)'
      )

      // Go back to the starting page
      await browser.back()

      // Navigate to the 60s page — should still be fresh, no new request
      await act(async () => {
        const link = await element(browser, 'a[href="/per-page-config/dynamic-stale-60"]')
        await link.click()
        await expect(await element(browser, '#dynamic-stale-60-content')).toHaveText(
          'Dynamic content (stale time 60s)'
        )
      }, 'no-requests')
    })

    test('per-page value overrides global staleTimes.dynamic regardless of direction', async ({
      browser,
    }) => {
      // The global staleTimes.dynamic is 30s. This test verifies that a per-page
      // value of 10s (smaller) causes the data to expire sooner, and a per-page
      // value of 60s (larger) causes the data to last longer.
      //
      // Instead of using browser.back() to return to a page that was already
      // visited, this test navigates forward to fresh "hub" pages. This avoids
      // flakiness caused by restored accordion state (from BFCache) triggering
      // uncontrolled re-prefetches outside the act scope.
      const { act, startDate } = await startBrowserWithFakeClock(browser, '/per-page-config')

      // Navigate to the 10s page
      await act(
        async () => {
          const toggle = await element(
            browser,
            'input[data-link-accordion="/per-page-config/dynamic-stale-10"]'
          )
          await toggle.click()
          const link = await element(browser, 'a[href="/per-page-config/dynamic-stale-10"]')
          await link.click()
        },
        { includes: 'Dynamic content (stale time 10s)' }
      )

      // Navigate forward to hub/a — a fresh page with its own accordion links.
      // Because this is a forward navigation to a never-visited page, the
      // accordions start closed and no uncontrolled prefetches are triggered.
      await act(
        async () => {
          const toggle = await element(
            browser,
            'input[data-link-accordion="/per-page-config/hub-a"]'
          )
          await toggle.click()
          const link = await element(browser, 'a[href="/per-page-config/hub-a"]')
          await link.click()
        },
        { includes: 'Hub a' }
      )

      // At 11s the 10s page should be stale, even though the global default
      // is 30s. This proves a smaller per-page value overrides the global.
      await browser.clock.setFixedTime(startDate + 11 * 1000)

      await act(
        async () => {
          const toggle = await element(
            browser,
            'input[data-link-accordion="/per-page-config/dynamic-stale-10"]'
          )
          await toggle.click()
          const link = await element(browser, 'a[href="/per-page-config/dynamic-stale-10"]')
          await link.click()
        },
        { includes: 'Dynamic content (stale time 10s)' }
      )

      // Navigate forward to hub/b
      await act(
        async () => {
          const toggle = await element(
            browser,
            'input[data-link-accordion="/per-page-config/hub-b"]'
          )
          await toggle.click()
          const link = await element(browser, 'a[href="/per-page-config/hub-b"]')
          await link.click()
        },
        { includes: 'Hub b' }
      )

      // Now navigate to the 60s page
      await act(
        async () => {
          const toggle = await element(
            browser,
            'input[data-link-accordion="/per-page-config/dynamic-stale-60"]'
          )
          await toggle.click()
          const link = await element(browser, 'a[href="/per-page-config/dynamic-stale-60"]')
          await link.click()
        },
        { includes: 'Dynamic content (stale time 60s)' }
      )

      // Navigate forward to hub/c
      await act(
        async () => {
          const toggle = await element(
            browser,
            'input[data-link-accordion="/per-page-config/hub-c"]'
          )
          await toggle.click()
          const link = await element(browser, 'a[href="/per-page-config/hub-c"]')
          await link.click()
        },
        { includes: 'Hub c' }
      )

      // At 42s from the 60s page's navigation (11s + 31s), the data should
      // still be fresh — the per-page value of 60s overrides the global 30s.
      await browser.clock.setFixedTime(startDate + 42 * 1000)

      await act(async () => {
        const toggle = await element(
          browser,
          'input[data-link-accordion="/per-page-config/dynamic-stale-60"]'
        )
        await toggle.click()
        const link = await element(browser, 'a[href="/per-page-config/dynamic-stale-60"]')
        await link.click()
        await expect(await element(browser, '#dynamic-stale-60-content')).toHaveText(
          'Dynamic content (stale time 60s)'
        )
      }, 'no-requests')
    })

    test('with parallel routes, uses the minimum stale time across all slots', async ({
      browser,
    }) => {
      const { act, startDate } = await startBrowserWithFakeClock(browser, '/per-page-config')

      // Navigate to a page with parallel routes: slot A has
      // unstable_dynamicStaleTime = 60, slot B has
      // unstable_dynamicStaleTime = 15. The effective stale time should be
      // min(60, 15) = 15.
      await act(
        async () => {
          const toggle = await element(
            browser,
            'input[data-link-accordion="/per-page-config/parallel-slots"]'
          )
          await toggle.click()
          const link = await element(browser, 'a[href="/per-page-config/parallel-slots"]')
          await link.click()
        },
        {
          includes: 'Slot A content',
        }
      )
      await expect(await element(browser, '#slot-a-content')).toHaveText(
        'Slot A content (stale time 60s)'
      )
      await expect(await element(browser, '#slot-b-content')).toHaveText(
        'Slot B content (stale time 15s)'
      )

      await browser.back()

      // At 14s both slots should still be fresh (min is 15s)
      await browser.clock.setFixedTime(startDate + 14 * 1000)

      await act(async () => {
        const link = await element(browser, 'a[href="/per-page-config/parallel-slots"]')
        await link.click()
        await expect(await element(browser, '#slot-a-content')).toHaveText(
          'Slot A content (stale time 60s)'
        )
        await expect(await element(browser, '#slot-b-content')).toHaveText(
          'Slot B content (stale time 15s)'
        )
      }, 'no-requests')

      await browser.back()

      // At 16s the data should be stale because slot B's stale time (15s)
      // has elapsed.
      await browser.clock.setFixedTime(startDate + 16 * 1000)

      await act(
        async () => {
          const link = await element(browser, 'a[href="/per-page-config/parallel-slots"]')
          await link.click()
        },
        { includes: 'Slot A content' }
      )
    })
  }
)
