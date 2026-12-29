// Ported from test/e2e/app-dir/prefetch-true-instant/prefetch-true-instant.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'

test.describe('prefetch={true} with instant route', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/prefetch-true-instant/prefetch-true-instant.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('is skipped', () => {})
    return
  }

  async function startBrowser(browser: Browser) {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })
    return act
  }

  async function expectCachedContent(browser: Browser) {
    const cached = browser.locator('#cached-content').first()
    await cached.waitFor({ timeout: 5_000 })
    await expect(cached).toContainText('Cached content')
  }

  async function expectDynamicContent(browser: Browser) {
    const dynamic = browser.locator('#dynamic-content').first()
    await dynamic.waitFor({ timeout: 5_000 })
    await expect(dynamic).toHaveText('Dynamic content')
  }

  test('does not include dynamic content in the prefetch when the target route has instant', async ({
    browser,
  }) => {
    const act = await startBrowser(browser)

    // Reveal the link to trigger a prefetch. Even though the Link has
    // prefetch={true}, the route has instant defined, so the
    // prefetch should be downgraded — it should include cached content
    // but NOT dynamic content.
    await act(async () => {
      await browser.locator('input[data-link-accordion="/target-page"]').click()
    }, [
      {
        includes: 'Cached content',
      },
      {
        includes: 'Dynamic content',
        block: 'reject',
      },
    ])

    // Navigate to the page. Block the navigation request so we can
    // verify which parts appear instantly from the prefetch cache.
    await act(async () => {
      await act(
        async () => {
          await browser.locator('a[href="/target-page"]').click()
        },
        {
          // Temporarily block the navigation request that fetches the
          // dynamic content. While blocked, the cached parts should
          // already be visible on screen.
          includes: 'Dynamic content',
          block: true,
        }
      )
      // The cached content should be visible immediately from the prefetch.
      await expectCachedContent(browser)
      // The dynamic content should NOT be on screen yet because the
      // navigation response is still blocked.
      expect(await browser.locator('#dynamic-content').count()).toBe(0)
    })

    // After the navigation response is unblocked, both parts should
    // be visible.
    await expectCachedContent(browser)
    await expectDynamicContent(browser)
  })

  test('also disables full prefetch when instant is on a layout, not the page', async ({
    browser,
  }) => {
    const act = await startBrowser(browser)

    // The layout has instant but the page does not. The
    // SubtreeHasPartialPrefetching bit should propagate up from the layout,
    // so prefetch={true} on the Link should still be downgraded.
    await act(async () => {
      await browser.locator('input[data-link-accordion="/layout-instant"]').click()
    }, [
      {
        includes: 'Cached content',
      },
      {
        includes: 'Dynamic content',
        block: 'reject',
      },
    ])

    // Navigate and verify the cached content appears instantly.
    await act(async () => {
      await act(
        async () => {
          await browser.locator('a[href="/layout-instant"]').click()
        },
        {
          includes: 'Dynamic content',
          block: true,
        }
      )
      await expectCachedContent(browser)
      expect(await browser.locator('#dynamic-content').count()).toBe(0)
    })

    await expectCachedContent(browser)
    await expectDynamicContent(browser)
  })

  test('does not downgrade the prefetch when the route only has instant, without a prefetch config', async ({
    browser,
  }) => {
    const act = await startBrowser(browser)

    // The route exports `instant = true` but no `prefetch` config, so it has
    // not opted into Partial Prefetching. The full prefetch should include
    // the dynamic content.
    await act(async () => {
      await browser.locator('input[data-link-accordion="/instant-only"]').click()
    }, [
      {
        includes: 'Cached content',
      },
      {
        includes: 'Dynamic content',
      },
    ])

    // Since the full prefetch already included the dynamic content, the
    // navigation should not issue any additional requests, and both parts
    // should be visible immediately.
    await act(async () => {
      await browser.locator('a[href="/instant-only"]').click()
      await expectCachedContent(browser)
      await expectDynamicContent(browser)
    }, 'no-requests')
  })
})
