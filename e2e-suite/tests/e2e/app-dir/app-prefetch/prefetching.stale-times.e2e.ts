// Ported from test/e2e/app-dir/app-prefetch/prefetching.stale-times.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlayBrowser } from '../../../../support/overlay.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'
import { click, createTimeController, readText, waitForElement } from './app-prefetch.util.ts'

test.describe('app dir - prefetching (custom staleTime)', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-prefetch/prefetching.stale-times.test.ts',
    setup: {
      files: {
        app: fileRef('app'),
      },
      nextConfig: {
        experimental: {
          staleTimes: {
            static: 30, // Minimum enforced by clientSegmentCache is 30 seconds
            dynamic: 5,
          },
        },
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('should skip next dev for now', () => {})
    return
  }

  test('should not fetch again when a static page was prefetched when navigating to it twice', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Reveal the link to trigger prefetch and wait for it to complete
    const link = await act(
      async () => {
        const reveal = await waitForElement(browser, '#accordion-to-static-page', 5_000)
        await reveal.click()
        return waitForElement(browser, '#to-static-page', 5_000)
      },
      { includes: 'Static Page [prefetch-sentinel]' }
    )

    // Navigate to static page - should use prefetched data with no additional requests
    await act(async () => {
      await link.click()
      const staticPageText = await readText(browser, '#static-page')
      expect(staticPageText).toBe('Static Page [prefetch-sentinel]')
    }, 'no-requests')

    // Reveal the "to-home" link and navigate back
    // Note: Not using act() here because behavior differs between cache models.
    // With clientSegmentCache, revealing may trigger a prefetch. Without it, home is already
    // cached so no prefetch occurs. Either way, navigation works with cached data.
    const reveal = await waitForElement(browser, '#accordion-to-home', 5_000)
    await reveal.click()
    const homeLink = await waitForElement(browser, '#to-home')
    await homeLink.click()
    await waitForElement(browser, '#accordion-to-static-page')

    // Reveal the static page link again since accordion is hidden after navigation
    await click(browser, '#accordion-to-static-page')
    await waitForElement(browser, '#to-static-page')

    // Navigate to static page again using the accordion - should still use cached data with no additional requests
    const staticPageText = await act(async () => {
      await click(browser, '#to-static-page')
      return readText(browser, '#static-page')
    }, 'no-requests')

    expect(staticPageText).toBe('Static Page [prefetch-sentinel]')
  })

  test('should fetch again when a static page was prefetched when navigating to it after the stale time has passed', async ({
    browser,
  }) => {
    let act!: RouterAct
    const timeController = createTimeController()
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Install time controller
    await timeController.install(overlayBrowser(browser))

    // Reveal the static-page link to trigger prefetch and wait for it to complete
    let link = await act(
      async () => {
        const reveal = await waitForElement(browser, '#accordion-to-static-page', 5_000)
        await reveal.click()
        return waitForElement(browser, '#to-static-page', 5_000)
      },
      { includes: 'Static Page [prefetch-sentinel]' }
    )

    // Navigate to static page - should use prefetched data with no additional requests
    await act(async () => {
      await link.click()
      await waitForElement(browser, '#static-page')
    }, 'no-requests')

    // Reveal the "to-home" link and navigate back
    const reveal = await waitForElement(browser, '#accordion-to-home', 5_000)
    await reveal.click()
    const homeLink = await waitForElement(browser, '#to-home')
    await homeLink.click()
    await waitForElement(browser, '#accordion-to-static-page')

    // Advance time past the stale time
    await timeController.advance(overlayBrowser(browser), 31000)

    // Reveal the static-page link to trigger prefetch and wait for it to complete
    link = await act(
      async () => {
        const reveal = await waitForElement(browser, '#accordion-to-static-page', 5_000)
        await reveal.click()
        return waitForElement(browser, '#to-static-page', 5_000)
      },
      { includes: 'Static Page [prefetch-sentinel]' }
    )

    // Navigate to static page - should use prefetched data with no additional requests
    await act(async () => {
      await link.click()
      await waitForElement(browser, '#static-page')
    }, 'no-requests')
  })

  // FIXME: Flaky test - investigate and re-enable
  test(
    'should not re-fetch cached data when navigating back to a route group',
    { skip: 'flaky, investigate and re-enable' },
    async ({ browser }) => {
      let act!: RouterAct
      // Just installing so that the page doesn't automatically move past dynamic stale time
      createTimeController()
      await openPage(browser, next, '/prefetch-auto-route-groups', {
        beforePageLoad(page) {
          act = createRouterAct(page)
        },
      })

      // Once the page has loaded, we expect a data fetch (initial page load)
      expect(await readText(browser, '#count')).toBe('1')

      // Navigate to a sub-page - this will trigger a data fetch
      await act(async () => {
        await click(browser, "[href='/prefetch-auto-route-groups/sub/foo']")
      })

      // Navigate back to the route group page - should use cached data with no additional fetch
      await act(async () => {
        await click(browser, "[href='/prefetch-auto-route-groups']")
        // Confirm that the dashboard page is still rendering the stale fetch count, as it should be cached
      }, 'no-requests')

      expect(await readText(browser, '#count')).toBe('1')

      // Navigate to a new sub-page - this will trigger another data fetch
      await act(async () => {
        await click(browser, "[href='/prefetch-auto-route-groups/sub/bar']")
      })

      // Finally, go back to the route group page - should use cached data with no additional fetch
      await act(async () => {
        await click(browser, "[href='/prefetch-auto-route-groups']")
      }, 'no-requests')

      // Confirm that the dashboard page is still rendering the stale fetch count, as it should be cached
      expect(await readText(browser, '#count')).toBe('1')

      // Reload the page to get the accurate total number of fetches
      await browser.reload()

      // The initial fetch, 2 sub-page fetches, and a final fetch when reloading the page
      expect(await readText(browser, '#count')).toBe('4')
    }
  )

  test('should fetch again when the initially visited static page is visited after the stale time has passed', async ({
    browser,
  }) => {
    let act!: RouterAct
    const timeController = createTimeController()
    await openPage(browser, next, '/static-page-no-prefetch', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Install time controller
    await timeController.install(overlayBrowser(browser))

    // Wait for the page to load (initial navigation request happened during browser load)
    await waitForElement(browser, '#static-page-no-prefetch')

    // Reveal the home link and wait for prefetch to complete, then navigate
    const homeLink = await act(
      async () => {
        const reveal = await waitForElement(browser, '#accordion-to-home', 5_000)
        await reveal.click()
        return waitForElement(browser, '#to-home', 5_000)
      },
      { includes: 'Home Page [prefetch-sentinel]' }
    )

    // Navigate to home - no additional requests since we just prefetched
    await homeLink.click()
    await waitForElement(browser, '#accordion-to-static-page')

    // Advance time past the stale time
    await timeController.advance(overlayBrowser(browser), 31000)

    // Reveal the link to static-page-no-prefetch and wait for prefetch
    const link = await act(
      async () => {
        const reveal = await waitForElement(browser, '#accordion-to-static-page-no-prefetch', 5_000)
        await reveal.click()
        return waitForElement(browser, '#to-static-page-no-prefetch', 5_000)
      },
      { includes: 'Static Page No Prefetch [prefetch-sentinel]' }
    )

    // Navigate back to static-page-no-prefetch - should use the fresh prefetch data
    const staticPageText = await act(async () => {
      await link.click()
      return readText(browser, '#static-page-no-prefetch')
    }, 'no-requests')
    expect(staticPageText).toBe('Static Page No Prefetch [prefetch-sentinel]')
  })

  test('should renew the stale time after refetching expired RSC data', async ({ browser }) => {
    let act!: RouterAct
    const timeController = createTimeController()
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Install time controller
    await timeController.install(overlayBrowser(browser))

    // Reveal the static-page link to trigger prefetch and wait for it to complete
    let link = await act(
      async () => {
        const reveal = await waitForElement(browser, '#accordion-to-static-page', 5_000)
        await reveal.click()
        return waitForElement(browser, '#to-static-page', 5_000)
      },
      { includes: 'Static Page [prefetch-sentinel]' }
    )

    // Navigate to static page (should use prefetched data with no additional requests)
    await act(async () => {
      await link.click()
      await waitForElement(browser, '#static-page')
    }, 'no-requests')

    // Reveal the "to-home" link and navigate back
    // Note: Not using act() here because behavior differs between cache models.
    // With clientSegmentCache, revealing may trigger a prefetch. Without it, home is already
    // cached so no prefetch occurs. Either way, navigation works with cached data.
    const reveal = await waitForElement(browser, '#accordion-to-home', 5_000)
    await reveal.click()
    const homeLink = await waitForElement(browser, '#to-home')
    await homeLink.click()
    await waitForElement(browser, '#accordion-to-static-page')

    // Advance time past the stale time
    await timeController.advance(overlayBrowser(browser), 31000)

    // Reveal the static-page link to trigger prefetch and wait for it to complete
    link = await act(
      async () => {
        const reveal = await waitForElement(browser, '#accordion-to-static-page', 5_000)
        await reveal.click()
        return waitForElement(browser, '#to-static-page', 5_000)
      },
      { includes: 'Static Page [prefetch-sentinel]' }
    )

    // Navigate to static page again (should use freshly prefetched data with no additional requests)
    await act(async () => {
      await link.click()
      await waitForElement(browser, '#static-page')
    }, 'no-requests')

    // Go back to home (reveal the link and navigate)
    // Note: Not using act() here because behavior differs between cache models.
    const reveal2 = await waitForElement(browser, '#accordion-to-home', 5_000)
    await reveal2.click()
    const homeLink2 = await waitForElement(browser, '#to-home')
    await homeLink2.click()
    await waitForElement(browser, '#accordion-to-static-page')

    // Advance time but not past the stale time (20 seconds < 30 second stale time - should still be fresh)
    await timeController.advance(overlayBrowser(browser), 20000)

    // Reveal the static-page link to trigger prefetch (should use cached data, not refetch)
    link = await act(async () => {
      const reveal = await waitForElement(browser, '#accordion-to-static-page', 5_000)
      await reveal.click()
      return waitForElement(browser, '#to-static-page', 5_000)
    }, 'no-requests')

    // Navigate to static page again (should NOT refetch - stale time should be renewed)
    // If this assertion passes, it means the stale time was properly renewed after the refetch
    const staticPageText = await act(async () => {
      await link.click()
      return readText(browser, '#static-page')
    }, 'no-requests')
    expect(staticPageText).toBe('Static Page [prefetch-sentinel]')
  })
})
