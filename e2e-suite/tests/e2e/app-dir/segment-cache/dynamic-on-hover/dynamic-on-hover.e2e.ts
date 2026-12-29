// Ported from test/e2e/app-dir/segment-cache/dynamic-on-hover/dynamic-on-hover.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createRouterAct, type RouterAct } from '../../../../../support/router-act.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { element } from '../segment-cache.util.ts'

test.describe('dynamic on hover', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/dynamic-on-hover/dynamic-on-hover.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('prefetching is disabled', () => {})
    return
  }

  test('prefetches the dynamic data for a Link on hover', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        act = createRouterAct(p)
      },
    })

    // This Link's unstable_dynamicOnHover prop is set to true
    const linkVisibilityToggle = await element(browser, 'input[data-link-accordion="/dynamic"]')

    // Reveal the link to start prefetching. Since the link has not been hovered
    // yet, the prefetch only includes static data.
    await act(async () => {
      await linkVisibilityToggle.click()
      await element(browser, 'a[href="/dynamic"]')
    }, [
      {
        includes: 'Static content in layout of dynamic page',
      },
      {
        includes: 'Loading dynamic data...',
      },
    ])

    // Hover over the link to prefetch the dynamic data
    const link = await element(browser, 'a[href="/dynamic"]')
    await act(async () => {
      await link.hover()
    }, [
      // The dynamic data was prefetched
      {
        includes: 'Dynamic content',
      },
      // The static content in the layout was not fetched again, because it
      // was already cached.
      {
        includes: 'Static content in layout of dynamic page',
        block: 'reject',
      },
    ])

    // When navigating to the page, no additional requests are issued, because
    // the entire page was prefetched.
    await act(async () => {
      await link.click()
    }, 'no-requests')
  })

  test('with Partial Prefetching, prefetches the navigation stage on hover', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        act = createRouterAct(p)
      },
    })

    // Reveal the link. It hasn't been hovered yet, so it only gets the shell.
    await act(
      async () => {
        await (await element(browser, 'input[data-link-accordion="/partial"]')).click()
        await element(browser, 'a[href="/partial"]')
      },
      { includes: 'Navigation content on partial page', block: 'reject' }
    )

    // Hover over the link. The route opts into Partial Prefetching, so
    // instead of a full prefetch, the link sends a runtime prefetch of the
    // navigation stage. It includes the content after navigation(), but not
    // the dynamic content.
    const link = await element(browser, 'a[href="/partial"]')
    await act(async () => {
      await link.hover()
    }, [
      { includes: 'Navigation content on partial page', kind: 'runtime' },
      { includes: 'Dynamic content on partial page', block: 'reject' },
    ])

    // The navigation shows the prefetched content right away, and only
    // fetches the dynamic content.
    await act(
      async () => {
        await link.click()
        // While the navigation response is blocked (we're still in the `act`
        // scope), the prefetched content is already visible.
        await expect(await element(browser, '#navigation-content')).toHaveText(
          'Navigation content on partial page'
        )
        await expect(await element(browser, '#dynamic-loading')).toHaveText(
          'Loading dynamic data...'
        )
      },
      { includes: 'Dynamic content on partial page' }
    )
    await expect(await element(browser, '#dynamic-content')).toHaveText(
      'Dynamic content on partial page'
    )
  })
})
