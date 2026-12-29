// Ported from test/e2e/app-dir/partial-prefetching-segment-config/partial-prefetching-segment-config.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'

test.describe('partial prefetching segment config', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/partial-prefetching-segment-config/partial-prefetching-segment-config.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('is skipped', () => {})
    return
  }

  test('includes dynamic data in the prefetch when the route has no partial prefetching config', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Reveal the link to trigger its prefetch. The Link has prefetch={true},
    // the target route has no per-segment config, and this app does NOT enable
    // partial prefetching globally. So the legacy behavior applies: the
    // prefetch is a full prefetch that includes dynamic data.
    //
    // This is the control case. It's the first place we assert the "dynamic IS
    // prefetched" direction, which proves the opt-in case below is meaningful.
    await act(
      async () => {
        await browser.locator('input[data-link-accordion="/default-route"]').click()
      },
      { includes: 'Default dynamic' }
    )
  })

  test('does not prefetch dynamic data for a route with prefetch = "partial"', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Reveal the link to trigger its prefetch. The Link has prefetch={true},
    // and the target route opts into partial prefetching via
    // `export const prefetch = 'partial'`. So the prefetch should
    // include the static shell, but NOT the dynamic data — even though the
    // global config does not enable partial prefetching.
    await act(async () => {
      await browser.locator('input[data-link-accordion="/partial-route"]').click()
    }, [{ includes: 'Partial static' }, { includes: 'Partial dynamic', block: 'reject' }])
  })
})
