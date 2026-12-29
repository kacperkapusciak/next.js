// Ported from test/e2e/app-dir/segment-cache/prefetch-inlining-no-cache-components/prefetch-inlining-no-cache-components.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../../support/open.ts'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { expectText } from '../element-text.util.ts'

test.describe('prefetch inlining without cacheComponents', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/segment-cache/prefetch-inlining-no-cache-components/prefetch-inlining-no-cache-components.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('prefetch hints are only computed during build', () => {})
    return
  }

  test('static page is prefetched with inlining', async ({ browser }) => {
    // Static pages always have hints computed during the build, regardless
    // of cacheComponents. Inlining should work normally.
    let page!: LivePage
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
      },
    })
    const act = createRouterAct(page)

    await act(
      async () => {
        await browser.locator('input[data-link-accordion="/static-page"]').click()
      },
      { includes: 'Static page' }
    )

    await act(async () => {
      await browser.locator('a[href="/static-page"]').click()
    }, 'no-requests')

    await expectText(browser, '#page-static', 'Static page')
  })

  test('dynamic page is fully prefetched with prefetch={true}', async ({ browser }) => {
    // Without cacheComponents, dynamic pages have no static shell and
    // therefore no prerender pass to compute inlining hints. With
    // prefetch={true} on the Link, the client should still fully prefetch
    // the dynamic page content.
    let page!: LivePage
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
      },
    })
    const act = createRouterAct(page)

    await act(
      async () => {
        await browser.locator('input[data-link-accordion="/dynamic-page"]').click()
      },
      { includes: 'Dynamic page' }
    )

    await act(async () => {
      await browser.locator('a[href="/dynamic-page"]').click()
    }, 'no-requests')

    await expectText(browser, '#page-dynamic', 'Dynamic page')
  })

  test('dynamic edge page is fully prefetched with prefetch={true}', async ({ browser }) => {
    // Edge runtime forces pages to be dynamic. Same as the non-edge
    // dynamic case: with prefetch={true}, the page content should be
    // fully prefetched before navigation.
    let page!: LivePage
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
      },
    })
    const act = createRouterAct(page)

    await act(
      async () => {
        await browser.locator('input[data-link-accordion="/dynamic-edge"]').click()
      },
      { includes: 'Dynamic edge page' }
    )

    await act(async () => {
      await browser.locator('a[href="/dynamic-edge"]').click()
    }, 'no-requests')

    await expectText(browser, '#page-dynamic-edge', 'Dynamic edge page')
  })
})
