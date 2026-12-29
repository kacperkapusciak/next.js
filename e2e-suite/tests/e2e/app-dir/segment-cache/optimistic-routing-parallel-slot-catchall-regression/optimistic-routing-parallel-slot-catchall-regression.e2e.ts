// Ported from test/e2e/app-dir/segment-cache/optimistic-routing-parallel-slot-catchall-regression/optimistic-routing-parallel-slot-catchall-regression.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createRouterAct, type RouterAct } from '../../../../../support/router-act.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { element } from '../segment-cache.util.ts'

test.describe('optimistic routing - parallel slot catch-all regression', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/segment-cache/optimistic-routing-parallel-slot-catchall-regression/optimistic-routing-parallel-slot-catchall-regression.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    // Optimistic routing is a production-build feature; in dev mode the
    // router does not have complete information about which routes
    // exist, so prediction is disabled.
    test('skipped in dev mode', () => {})
    return
  }

  // Regression test: a route with a parallel slot whose route is a
  // required catch-all (e.g., /[teamSlug] with an
  // `@actions/[...catchAll]` slot) used to poison route prediction.
  // After visiting /myteam, navigating to a longer sibling URL like
  // /myteam/myproject would reuse a prediction derived from the
  // @actions slot's catch-all, resolving the URL to the team-page
  // content even though /myteam/myproject is a separate route. The
  // router skipped the server fetch entirely under the (incorrect)
  // assumption that the URL was already known.
  //
  // Detection: visit /myteam (which would teach the bad prediction).
  // Then click /myteam/myproject and wait for a response containing
  // "PROJECT PAGE". With the bug, no server fetch happens, so "PROJECT
  // PAGE" never arrives and the `act` waiter rejects. With the fix, no
  // prediction matches /myteam/myproject and a real server fetch
  // delivers the project page.
  test('does not match a parallel-slot catch-all for an unrelated sibling URL', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Reveal + click /myteam (a /[teamSlug] route). Its layout
    // includes an `@actions/[...catchAll]` parallel slot. Visiting
    // /myteam would, under the bug, teach the router a prediction
    // that wrongly matches longer sibling URLs.
    await act(
      async () => {
        const toggle = await element(browser, 'input[data-link-accordion="/myteam"]')
        await toggle.click()
        const link = await element(browser, 'a[href="/myteam"]')
        await link.click()
      },
      { includes: 'TEAM OVERVIEW' }
    )
    await expect(await element(browser, 'h1')).toHaveText('TEAM OVERVIEW')

    // Reveal + click /myteam/myproject — a sibling URL whose data is
    // not already cached. Without the fix, the router uses the
    // incorrect prediction taught by the previous step and skips the
    // server fetch; "PROJECT PAGE" never arrives and `act` rejects.
    // With the fix, no prediction matches /myteam/myproject and a
    // real server fetch delivers the project page.
    await act(
      async () => {
        const toggle = await element(browser, 'input[data-link-accordion="/myteam/myproject"]')
        await toggle.click()
        const link = await element(browser, 'a[href="/myteam/myproject"]')
        await link.click()
      },
      { includes: 'PROJECT PAGE' }
    )
    await expect(await element(browser, 'h1')).toHaveText('PROJECT PAGE')
  })
})
