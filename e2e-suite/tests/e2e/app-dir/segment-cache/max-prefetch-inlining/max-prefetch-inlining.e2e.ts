// Ported from test/e2e/app-dir/segment-cache/max-prefetch-inlining/max-prefetch-inlining.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import cheerio from 'cheerio'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../../support/open.ts'
import { element } from '../segment-cache.util.ts'

// Tests prefetch inlining with maxSize and maxBundleSize set to Infinity,
// which inlines all segments into a single response per route. This
// approximates the behavior of pre-Segment Cache (pre-Next 16) prefetching,
// where all prefetch data was bundled into one response. The tradeoff is that
// you lose the benefits of per-layout deduplication across routes.
//
// This is a special case of the general prefetch inlining feature tested in
// the sibling `prefetch-inlining` directory. We may consolidate these tests
// in the future.
test.describe('max prefetch inlining', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/max-prefetch-inlining/max-prefetch-inlining.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('disabled in development', () => {})
    return
  }

  test('bundles all segment data into a single request per route', async ({ browser }) => {
    // The test app has two routes that are 5 segments deep:
    //   /shared/a/b/c  and  /shared/a/d/e
    // Without inlining, prefetching each route would issue one request per
    // segment plus one for the head (6+ requests). With inlining enabled,
    // all segment data is bundled into a single response. Under App Shells a
    // route is prefetched in two phases (App Shell + per-link), and each phase
    // may issue a /_tree request plus an inlined segment-data request, so
    // revealing a link produces at most 4 prefetch requests per route — still
    // far fewer than the un-inlined per-segment requests.

    let rscRequestCount = 0
    let page!: LivePage

    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
        p.on('request', (request) => {
          if (request.headers()['rsc']) {
            rscRequestCount++
          }
        })
      },
    })
    const act = createRouterAct(page)

    // Reveal the first link to trigger a prefetch of /shared/a/b/c
    await act(
      async () => {
        await (await element(browser, 'input[data-link-accordion="/shared/a/b/c"]')).click()
      },
      {
        includes: 'Page C',
      }
    )

    // Snapshot the request count before revealing the second link
    const countBeforeSecondPrefetch = rscRequestCount

    // Reveal the second link to trigger a prefetch of /shared/a/d/e
    await act(
      async () => {
        await (await element(browser, 'input[data-link-accordion="/shared/a/d/e"]')).click()
      },
      {
        includes: 'Page E',
      }
    )

    // The delta counts raw `rsc` requests via the listener above (NOT through
    // `act`, which ignores App Shell requests), so it includes the App Shell
    // prefetch as well as the per-link prefetch. Each may issue a /_tree request
    // plus an inlined segment-data request, so the delta is at most 4. Without
    // inlining there would be 6+ individual segment requests.
    const delta = rscRequestCount - countBeforeSecondPrefetch
    expect(delta).toBeLessThanOrEqual(4)

    // Navigate to the second route. Because the data was fully prefetched,
    // there should be no additional requests.
    await act(async () => {
      await (await element(browser, 'a[href="/shared/a/d/e"]')).click()
    }, 'no-requests')

    // Verify the page rendered correctly
    await expect(await element(browser, '#page-e')).toHaveText('Page E')
  })

  test('works with dynamic routes', async () => {
    // Regression test: the build previously failed with
    // "Invariant: missing __PAGE__ segmentPath" when prefetchInlining was
    // combined with dynamic routes.
    const $ = cheerio.load(await (await fetch(next.url + '/dynamic/hello')).text())
    expect($('#dynamic-page').text()).toBe('hello')
  })

  test('deduplicates inlined prefetch requests for the same route', async ({ browser }) => {
    // Two links point to the same route (/shared/a/b/c). When the first
    // link is revealed, its prefetch spawns an inlined request. While
    // that request is still pending, revealing the second link should
    // not spawn any additional requests because the segments are already
    // Pending from the first task.
    let page!: LivePage

    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
      },
    })
    const act = createRouterAct(page)

    await act(
      async () => {
        // Reveal the first link, blocking its response so the prefetch
        // stays in-flight.
        await act(async () => {
          await (await element(browser, 'input[data-link-accordion="/shared/a/b/c"]')).click()
        }, 'block')

        // While the first prefetch is still pending, reveal a second
        // link to the same route. This should not spawn any new
        // requests because the segments are already Pending.
        await act(async () => {
          await (await element(browser, 'input[data-link-accordion="duplicate-a"]')).click()
        }, 'no-requests')
      },
      {
        includes: 'Page C',
      }
    )

    // Navigate to the route. Because the data was fully prefetched,
    // no additional requests are needed.
    await act(async () => {
      await (await element(browser, 'a[href="/shared/a/b/c"]')).click()
    }, 'no-requests')

    await expect(await element(browser, '#page-c')).toHaveText('Page C')
  })
})
