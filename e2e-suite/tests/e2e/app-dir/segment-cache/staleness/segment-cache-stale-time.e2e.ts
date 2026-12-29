// Ported from test/e2e/app-dir/segment-cache/staleness/segment-cache-stale-time.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { livePage } from '../../../../../support/live-page.ts'
import { openPage } from '../../../../../support/open.ts'
import { element } from '../../element.util.ts'

test.describe(
  'segment cache (staleness)',
  { skip: isNextDev && 'disabled in development / deployment' },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/segment-cache/staleness/segment-cache-stale-time.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('entry expires when its stale time has elapsed', async ({ browser }) => {
      await openPage(browser, next, '/')
      const act = createRouterAct(livePage())

      await browser.clock.install()

      // Reveal the link to trigger a prefetch
      const toggle2MinutesLink = await element(
        browser,
        'input[data-link-accordion="/stale-2-minutes"]'
      )
      const toggle4MinutesLink = await element(
        browser,
        'input[data-link-accordion="/stale-4-minutes"]'
      )
      await act(
        async () => {
          await toggle2MinutesLink.click()
          await element(browser, 'a[href="/stale-2-minutes"]')
        },
        {
          includes: 'Content with stale time of 2 minutes',
        }
      )
      await act(
        async () => {
          await toggle4MinutesLink.click()
          await element(browser, 'a[href="/stale-4-minutes"]')
        },
        {
          includes: 'Content with stale time of 4 minutes',
        }
      )

      // Hide the links
      await toggle2MinutesLink.click()
      await toggle4MinutesLink.click()

      // Fast forward 2 minutes and 1 millisecond
      await browser.clock.fastForward(2 * 60 * 1000 + 1)

      // Reveal the links again to trigger new prefetch tasks
      await act(
        async () => {
          await toggle2MinutesLink.click()
          await element(browser, 'a[href="/stale-2-minutes"]')
        },
        // The page with a stale time of 2 minutes is requested again
        // because its stale time elapsed.
        {
          includes: 'Content with stale time of 2 minutes',
        }
      )

      await act(
        async () => {
          await toggle4MinutesLink.click()
          await element(browser, 'a[href="/stale-4-minutes"]')
        },
        // The page with a stale time of 4 minutes is *not* requested again
        // because it's still fresh.
        'no-requests'
      )
    })

    test('expires runtime prefetches when their stale time has elapsed', async ({ browser }) => {
      await openPage(browser, next, '/')
      const act = createRouterAct(livePage())

      await browser.clock.install()

      // Reveal the links to trigger a runtime prefetch
      const toggle2MinutesLink = await element(
        browser,
        'input[data-link-accordion="/runtime-stale-2-minutes"]'
      )
      const toggle4MinutesLink = await element(
        browser,
        'input[data-link-accordion="/runtime-stale-4-minutes"]'
      )
      await act(
        async () => {
          await toggle2MinutesLink.click()
          await element(browser, 'a[href="/runtime-stale-2-minutes"]')
        },
        {
          includes: 'Content with stale time of 2 minutes',
        }
      )
      await act(
        async () => {
          await toggle4MinutesLink.click()
          await element(browser, 'a[href="/runtime-stale-4-minutes"]')
        },
        {
          includes: 'Content with stale time of 4 minutes',
        }
      )

      // Hide the links
      await toggle2MinutesLink.click()
      await toggle4MinutesLink.click()

      // Fast forward 2 minutes and 1 millisecond
      await browser.clock.fastForward(2 * 60 * 1000 + 1)

      // Reveal the links again to trigger new prefetch tasks
      await act(
        async () => {
          await toggle2MinutesLink.click()
          await element(browser, 'a[href="/runtime-stale-2-minutes"]')
        },
        // The page with a stale time of 2 minutes is requested again
        // because its stale time elapsed.
        {
          includes: 'Content with stale time of 2 minutes',
        }
      )

      await act(
        async () => {
          await toggle4MinutesLink.click()
          await element(browser, 'a[href="/runtime-stale-4-minutes"]')
        },
        // The page with a stale time of 4 minutes is *not* requested again
        // because it's still fresh.
        'no-requests'
      )
    })

    test('entry expires when its stale time has elapsed (for a cache with a hanging input)', async ({
      browser,
    }) => {
      const startDate = Date.now()

      await browser.clock.install()
      await browser.clock.setFixedTime(startDate)
      await openPage(browser, next, '/')
      const act = createRouterAct(livePage())

      // Reveal the link to trigger a prefetch
      const linkAccordion = await element(
        browser,
        'input[data-link-accordion="/hanging-input-stale-4-minutes"]'
      )
      await act(
        async () => {
          await linkAccordion.click()
        },
        {
          includes: 'Content with stale time of 4 minutes',
        }
      )

      // Hide the link
      await linkAccordion.click()

      // Fast forward to <start> + 4 minutes and 1 millisecond
      await browser.clock.setFixedTime(startDate + 4 * 60 * 1000 + 1)

      // Reveal the link again to trigger a new prefetch task
      await act(
        async () => {
          await linkAccordion.click()
        },
        // The page with a stale time of 4 minutes is requested again
        {
          includes: 'Content with stale time of 4 minutes',
        }
      )
    })

    test('reuses dynamic data up to the staleTimes.dynamic threshold', async ({ browser }) => {
      const startDate = Date.now()

      await browser.clock.install()
      await browser.clock.setFixedTime(startDate)
      await openPage(browser, next, '/')

      const act = createRouterAct(livePage())

      // Navigate to the dynamic page
      await act(
        async () => {
          const toggle = await element(browser, 'input[data-link-accordion="/dynamic"]')
          await toggle.click()
          const link = await element(browser, 'a[href="/dynamic"]')
          await link.click()
        },
        {
          includes: 'Dynamic content',
        }
      )
      await expect(await element(browser, '#dynamic-content')).toHaveText('Dynamic content')

      await browser.back()

      // Advance time by 29 seconds. staleTimes.dynamic is configured as 30s, so
      // if we navigate to the same link again, the old data should be reused
      // without a new network request.
      await browser.clock.setFixedTime(startDate + 29 * 1000)

      await act(async () => {
        const link = await element(browser, 'a[href="/dynamic"]')
        await link.click()
        // The next page is immediately rendered
        await expect(await element(browser, '#dynamic-content')).toHaveText('Dynamic content')
      }, 'no-requests')

      await browser.back()

      // Advance an additional second. This time, if we navigate to the link
      // again, the data is stale, so we issue a new request.
      await browser.clock.setFixedTime(startDate + 30 * 1000)

      await act(
        async () => {
          const link = await element(browser, 'a[href="/dynamic"]')
          await link.click()
        },
        { includes: 'Dynamic content' }
      )
      await expect(await element(browser, '#dynamic-content')).toHaveText('Dynamic content')
    })

    test('caches omitted from the prerender should not affect when the prefetch is expired', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      const act = createRouterAct(livePage())

      await browser.clock.install()

      // Reveal the link to trigger a prefetch
      await act(
        async () => {
          await (await element(browser, 'input[data-link-accordion="/seconds"]')).click()
          await element(browser, 'a[href="/seconds"]')
        },
        {
          // cacheLife("seconds") should be excluded from a static prerender
          includes: 'Short-lived cached content',
          block: 'reject',
        }
      )

      // Hide the link
      await (await element(browser, 'input[data-link-accordion="/seconds"]')).click()

      // Fast forward 30 seconds and 1 millisecond
      // (matching the staleness of the "seconds" profile)
      const timeStep = 30 * 1000 + 1
      await browser.clock.fastForward(timeStep)

      // Reveal the link again to trigger new prefetch tasks.
      // The cache with `cacheLife('seconds'`) should not affect the stale time of the prefetch,
      // because we omit it from the prerender, so we shouldn't refetch anything yet.
      await act(async () => {
        await (await element(browser, 'input[data-link-accordion="/seconds"]')).click()
        await element(browser, 'a[href="/seconds"]')
      }, 'no-requests')

      // Hide the link again
      await (await element(browser, 'input[data-link-accordion="/seconds"]')).click()

      // Fast forward to 5 minutes and 1 millisecond after the prefetch.
      // (matching the staleness of the "minutes" profile)
      // Note that we should exclude the timestep we've already done.
      await browser.clock.fastForward(5 * 60 * 1000 + 1 - timeStep)

      // Reveal the link to trigger a prefetch.
      // The longer-lived cache we used on the page should make the previous prefetch expire,
      // so we should issue a new request.
      await act(
        async () => {
          await (await element(browser, 'input[data-link-accordion="/seconds"]')).click()
          await element(browser, 'a[href="/seconds"]')
        },
        {
          includes: 'Short-lived cached content',
          block: 'reject',
        }
      )
    })
  }
)
