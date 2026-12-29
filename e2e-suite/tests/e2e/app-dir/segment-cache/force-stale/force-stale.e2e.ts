// Ported from test/e2e/app-dir/segment-cache/force-stale/force-stale.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createRouterAct, type RouterAct } from '../../../../../support/router-act.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { element } from '../segment-cache.util.ts'

test.describe('force stale', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/force-stale/force-stale.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('prefetching is disabled in dev', () => {})
    return
  }

  test(
    'during a navigation, don\'t request segments that have a pending "full" ' +
      'prefetch already in progress',
    async ({ browser }) => {
      let act!: RouterAct
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          act = createRouterAct(p)
        },
      })

      await act(
        async () => {
          // Reveal a link to a dynamic page. The Link has prefetch={true}, so the
          // full page data is prefetched, including dynamic content.
          const toggleLinkVisibility = await element(
            browser,
            'input[data-link-accordion="/dynamic"]'
          )
          await act(async () => await toggleLinkVisibility.click(), {
            includes: 'Dynamic page content',
            // Block the data from loading into the client so we can test what
            // happens if we request the same segment again during a navigation.
            block: true,
          })

          // Initiate a navigation to the dynamic page. Even though the dynamic
          // content from the prefetch hasn't loaded yet, the router should not
          // request the same segment again, because it knows the data it
          // receives from the prefetch will be complete. This assumption is
          // _only_ correct for "full" prefetches, because we explicitly instruct
          // the server not to omit any dynamic or runtime data.
          const link = await element(browser, 'a[href="/dynamic"]')
          await link.click()
        },
        // There should have been no additional requests upon navigation
        'no-requests'
      )

      // The data successfully streams in.
      const content = await element(browser, '#dynamic-page-content')
      await expect(content).toHaveText('Dynamic page content')
    }
  )

  test(
    'during a "full" prefetch, read from bfcache before issuing new ' + 'prefetch request',
    async ({ browser }) => {
      let act!: RouterAct
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          act = createRouterAct(p)
        },
      })

      // Navigate to the dynamic page using the link without prefetch.
      // This will fetch the page data and store it in the bfcache.
      await act(
        async () => {
          const link = await element(browser, '#link-without-prefetch')
          await link.click()
        },
        {
          includes: 'Dynamic page content',
        }
      )

      // Navigate back to the home page
      await browser.back()

      // Now reveal a link with prefetch={true} to the same page. Because we've
      // already navigated to this page, the route entry and segment data
      // should already be in the cache. The prefetch should reuse the cached
      // data instead of making a new request to the server.
      await act(async () => {
        const toggleLinkVisibility = await element(browser, 'input[data-link-accordion="/dynamic"]')
        await toggleLinkVisibility.click()
      }, 'no-requests')
    }
  )

  test(
    'a prefetch={true} link fetches only the dynamic data that a default ' +
      'prefetch of the same URL left out',
    async ({ browser }) => {
      let act!: RouterAct
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          act = createRouterAct(p)
        },
      })

      // Reveal a default link. The prefetch includes the static layout and
      // the loading state, but not the dynamic page content. (With Cache
      // Components this is a per-segment static prefetch; without, it's a
      // prefetch up to the loading boundary.)
      await act(async () => {
        const toggle = await element(
          browser,
          'input[data-link-accordion="partially-static-default"]'
        )
        await toggle.click()
      }, [
        { includes: 'Static layout content' },
        { includes: 'Partially static page content', block: 'reject' },
      ])

      // Reveal a prefetch={true} link to the same URL. It requests the
      // dynamic page content, but not the layout, which is already cached.
      await act(async () => {
        const toggle = await element(browser, 'input[data-link-accordion="partially-static-full"]')
        await toggle.click()
      }, [
        { includes: 'Partially static page content' },
        { includes: 'Static layout content', block: 'reject' },
      ])

      // Everything was prefetched, so the navigation makes no requests.
      await act(async () => {
        const link = await element(browser, '#partially-static-default')
        await link.click()
      }, 'no-requests')
      await expect(await element(browser, '#partially-static-layout')).toHaveText(
        'Static layout content'
      )
      await expect(await element(browser, '#partially-static-page')).toHaveText(
        'Partially static page content'
      )
    }
  )

  test(
    'during a navigation, request the segments that a default prefetch ' +
      'still in flight leaves out',
    async ({ browser }) => {
      let act!: RouterAct
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          act = createRouterAct(p)
        },
      })

      await act(
        async () => {
          // Reveal a default link, and hold the prefetch response, so the
          // navigation starts while it's still in flight. (Without Cache
          // Components, this is a prefetch up to the loading boundary, so it
          // leaves out the page below it.)
          await act(
            async () => {
              const toggle = await element(
                browser,
                'input[data-link-accordion="partially-static-default"]'
              )
              await toggle.click()
            },
            { includes: 'Static layout content', block: true }
          )

          const link = await element(browser, '#partially-static-default')
          await link.click()
        },
        // The navigation requests the page, instead of waiting for a
        // prefetch that won't have it.
        { includes: 'Partially static page content' }
      )
      await expect(await element(browser, '#partially-static-page')).toHaveText(
        'Partially static page content'
      )
    }
  )

  test(
    'a default link does not re-request data already fetched by a ' +
      'prefetch={true} link to the same URL',
    async ({ browser }) => {
      let act!: RouterAct
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          act = createRouterAct(p)
        },
      })

      // The prefetch={true} link fetches the whole page, including the
      // dynamic content.
      await act(async () => {
        const toggle = await element(browser, 'input[data-link-accordion="partially-static-full"]')
        await toggle.click()
      }, [{ includes: 'Static layout content' }, { includes: 'Partially static page content' }])

      // A default link to the same URL has nothing left to prefetch.
      await act(async () => {
        const toggle = await element(
          browser,
          'input[data-link-accordion="partially-static-default"]'
        )
        await toggle.click()
      }, 'no-requests')

      // Navigating from the default link makes no requests either.
      await act(async () => {
        const link = await element(browser, '#partially-static-default')
        await link.click()
      }, 'no-requests')
      await expect(await element(browser, '#partially-static-page')).toHaveText(
        'Partially static page content'
      )
    }
  )

  test(
    'a prefetch="navigation" link does a full prefetch, like ' + 'prefetch={true}',
    async ({ browser }) => {
      let act!: RouterAct
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          act = createRouterAct(p)
        },
      })

      // This route doesn't opt into Partial Prefetching, so a link that asks
      // for the navigation stage gets the whole page, including the dynamic
      // content.
      await act(async () => {
        const toggle = await element(
          browser,
          'input[data-link-accordion="partially-static-navigation"]'
        )
        await toggle.click()
      }, [{ includes: 'Static layout content' }, { includes: 'Partially static page content' }])

      // Everything was prefetched, so the navigation makes no requests.
      await act(async () => {
        const link = await element(browser, '#partially-static-navigation')
        await link.click()
      }, 'no-requests')
      await expect(await element(browser, '#partially-static-page')).toHaveText(
        'Partially static page content'
      )
    }
  )

  test('back/forward navigations do not make requests', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        act = createRouterAct(p)
      },
    })

    await act(
      async () => {
        const link = await element(browser, '#link-without-prefetch')
        await link.click()
      },
      { includes: 'Dynamic page content' }
    )
    await expect(await element(browser, '#dynamic-page-content')).toHaveText('Dynamic page content')

    // Both pages are restored from the back/forward cache.
    await act(async () => {
      await browser.back()
    }, 'no-requests')
    await element(browser, '#link-without-prefetch')

    await act(async () => {
      await browser.forward()
    }, 'no-requests')
    await expect(await element(browser, '#dynamic-page-content')).toHaveText('Dynamic page content')
  })
})
