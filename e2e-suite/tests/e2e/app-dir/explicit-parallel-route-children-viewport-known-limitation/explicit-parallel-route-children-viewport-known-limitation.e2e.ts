// Ported from test/e2e/app-dir/explicit-parallel-route-children-viewport-known-limitation/explicit-parallel-route-children-viewport-known-limitation.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

const isCacheComponentsEnabled = process.env.__NEXT_CACHE_COMPONENTS === 'true'

test.describe('explicit parallel route children viewport limitation', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/explicit-parallel-route-children-viewport-known-limitation/explicit-parallel-route-children-viewport-known-limitation.test.ts',
    setup: {
      // Cache Components requires this route to declare `instant = false`, but
      // that declaration is invalid when Cache Components is disabled. Delay
      // startup only in that mode so we can add the declaration to the isolated
      // fixture first.
      skipStart: isCacheComponentsEnabled,
      // A deployed fixture cannot be patched before startup. The ordinary deploy
      // run remains covered; Cache Components behavior is exercised in the local
      // dev and production test runs.
      skipDeployment: isCacheComponentsEnabled,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.beforeAll(async () => {
    if (!isCacheComponentsEnabled) return

    // generateViewport uses connection() so its failure happens at request
    // time. A viewport cannot be deferred behind Suspense, so Cache Components
    // otherwise rejects the route during instant validation before this test
    // can reach the MetadataOutlet behavior it is meant to cover. Opting this
    // isolated copy into a blocking response makes the fixture valid without
    // changing the behavior under test.
    await next.patchFile('app/@slot/viewport-error/page.tsx', (contents) =>
      contents!.replace(
        "import { connection } from 'next/server'",
        "import { connection } from 'next/server'\n\nexport const instant = false"
      )
    )
    await next.call('start')
  })

  test('documents how a named-only route handles a viewport error', async ({ browser }) => {
    const response = await fetch(next.url + '/viewport-error')

    // TODO(explicit-parallel-route-children): This intentionally asserts broken behavior.
    // MetadataOutlet is currently passed only through the children branch of a
    // parallel route tree. This fixture has a real @slot page but intentionally
    // has no children branch, so an initial render never places the outlet next
    // to the page. The viewport promise can therefore reject without reaching
    // the root error boundary, and the page is served successfully. Ultimately
    // this should surface the viewport error, just like the soft navigation
    // asserted below in both rendering modes.
    expect(response.status).toBe(200)

    await openPage(browser, next, '/viewport-error')
    await expect(browser.locator('#viewport-page').first()).toHaveText('Viewport page')

    let act!: ReturnType<typeof createRouterAct>
    await openPage(browser, next, '/success', {
      beforePageLoad(page) {
        act = createRouterAct(page, { allowErrorStatusCodes: [500] })
      },
    })

    await act(async () => {
      await browser.locator('input[data-link-accordion="/viewport-error"]').first().click()
      await browser.locator('a[href="/viewport-error"]').first().click()
    })

    // This is the intended behavior. A soft navigation starts rendering at the
    // changed @slot branch, so the page receives MetadataOutlet and its viewport
    // error reaches the root error boundary. This works both with and without
    // Cache Components. Initial loads should eventually behave the same way; at
    // that point the assertions above should be flipped to expect this boundary.
    await expect(browser.locator('#root-error').first()).toHaveText('Root error')
  })
})
