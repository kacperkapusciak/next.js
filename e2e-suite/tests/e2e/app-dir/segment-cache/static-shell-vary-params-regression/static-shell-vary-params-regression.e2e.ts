// Ported from test/e2e/app-dir/segment-cache/static-shell-vary-params-regression/static-shell-vary-params-regression.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { livePage } from '../../../../../support/live-page.ts'
import { openPage } from '../../../../../support/open.ts'
import { element } from '../../element.util.ts'

test.describe(
  'segment cache - static shell vary params regression',
  { skip: isNextDev && 'depends on build-time prerenders' },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/app-dir/segment-cache/static-shell-vary-params-regression/static-shell-vary-params-regression.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    // Regression test for a segment cache keying bug.
    //
    // During the Shell prefetch phase, the client used to store whatever came
    // back at `tree.shellVaryPath`, which replaces every non-root param with
    // Fallback. That's only correct when the payload really doesn't depend on
    // the params.
    //
    // On an optional catch-all, the index (empty slug) is the case that hit
    // this: prefetching /docs poisoned /docs/alpha and /docs/beta, so later
    // navigations rendered the index page and skipped the network entirely.
    //
    // The fix keys entries by the vary params the server reports, so we only
    // use the shell path when the segment really doesn't depend on the params.
    // The server also keeps the index's absent slug out of the shell, like any
    // other param, so the shared shell has no slug-dependent content.
    test('does not serve the catch-all index page for a different slug', async ({ browser }) => {
      await openPage(browser, next, '/')
      const act = createRouterAct(livePage(), { includeAppShellRequests: true })

      // Prefetch the fully static index of the optional catch-all route. This is
      // the payload that used to be stored at the shell vary path.
      await act(
        async () => {
          await (await element(browser, 'input[data-link-accordion="/docs"]')).click()
        },
        { includes: 'Docs: index' }
      )

      // Navigate there. Fully prefetched, so nothing should be requested.
      await act(async () => {
        await (await element(browser, 'a[href="/docs"]')).click()
        await expect(await element(browser, '#docs-page-index')).toHaveText('Docs: index')
      }, 'no-requests')

      // Now prefetch a different slug on the same route. The shared shell is
      // already cached, and a shell link only needs the shell, so nothing is
      // requested.
      await act(async () => {
        await (await element(browser, 'input[data-link-accordion="/docs/alpha"]')).click()
      }, 'no-requests')

      // The navigation fetches alpha's page. Before the fix, the index's page
      // segment was stored at the shell vary path and marked complete, so this
      // rendered the index page without a request.
      await act(
        async () => {
          await (await element(browser, 'a[href="/docs/alpha"]')).click()
        },
        { includes: 'Docs: alpha' }
      )
      await expect(await element(browser, '#docs-page-alpha')).toHaveText('Docs: alpha')
    })
  }
)
