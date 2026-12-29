// Ported from test/e2e/app-dir/segment-cache/client-params/client-params.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('client params', { skip: isNextDev && 'prefetching is disabled' }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/client-params/client-params.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('client segments that access dynamic params are fully statically prefetchable', async ({
    browser,
  }) => {
    let act!: ReturnType<typeof createRouterAct>
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Prefetch the page. Although this page access dynamic params, it only
    // does so inside segments that are marked with "use cache". So we should
    // be able to fully prefetch them, without invoking a dynamic server render.
    const toggleLinkVisibility = browser.locator('input[data-link-accordion="/clothing/1"]')
    await toggleLinkVisibility.waitFor({ timeout: 5_000 })
    await act(async () => {
      await toggleLinkVisibility.click()
    })

    // Navigate to the fully prefetched page. There should be no
    // additional request.
    const link = browser.locator('a[href="/clothing/1"]')
    await link.waitFor({ timeout: 5_000 })
    await act(async () => {
      await link.click()
    }, 'no-requests')

    // Confirm the dynamic params were correctly rendered by the client.
    await expect(browser.locator('#category-header')).toHaveText('Category: clothing')
    await expect(browser.locator('#product')).toHaveText('Product: 1')
  })
})
