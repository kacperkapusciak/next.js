// Ported from test/e2e/app-dir/segment-cache/search-params/segment-cache-search-params.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../../support/router-act.ts'
import { expectText, expectTextToContain } from '../element-text.util.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('segment cache (search params)', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/search-params/segment-cache-search-params.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())
  if (isNextDev) {
    test('ppr is disabled', () => {})
    return
  }

  test('prefetches new vary data for a query-only navigation from the active page', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/search-params/target-page?searchParam=initial', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })
    await expectTextToContain(browser, '#target-page-with-search-param', 'Search param: initial')
    await act(
      async () => {
        await browser
          .locator('input[data-link-accordion="/search-params/target-page?searchParam=query_only"]')
          .click()
      },
      { includes: 'Search param: query_only' }
    )
    await act(async () => {
      await browser.locator('a[href="/search-params/target-page?searchParam=query_only"]').click()
    }, 'no-requests')
    await expectTextToContain(browser, '#target-page-with-search-param', 'Search param: query_only')
  })

  test('navigates to a prefetched page with encoded and repeated search params', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/search-params/target-page?searchParam=initial', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Prefetch the shell before navigating. This URL uses both space encodings,
    // unescaped punctuation, a bare key, and interleaved repeated values.
    await act(async () => {
      await browser
        .locator(
          'input[data-link-accordion="/search-params/target-page?searchParam=hello+world,/x&unused&searchParam=another%20value"]'
        )
        .click()
    })
    await act(
      async () => {
        await browser
          .locator(
            'a[href="/search-params/target-page?searchParam=hello+world,/x&unused&searchParam=another%20value"]'
          )
          .click()
      },
      { includes: 'Search param: hello world,/x,another value' }
    )
    await expectText(
      browser,
      '#target-page-with-search-param',
      'Search param: hello world,/x,another value'
    )
    expect(new URL(await browser.url()).search).toBe(
      '?searchParam=hello+world,/x&unused&searchParam=another%20value'
    )
  })

  test('when fetching with PPR, does not include search params in the cache key', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/search-params', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Prefetch a page with search param `a_PPR`.
    const revealA = browser.locator(
      'input[data-link-accordion="/search-params/target-page?searchParam=a_PPR"]'
    )
    await revealA.waitFor({ timeout: 5_000 })
    await act(
      async () => {
        await revealA.click()
      },
      // The response will include a shell of the page, but nothing that is
      // based on the search param.
      {
        includes:
          // This is the id assigned to a container div
          'target-page-with-search-param',
      }
    )

    // Prefetch the same page but with the search param changed to `c_PPR`.
    const revealC = browser.locator(
      'input[data-link-accordion="/search-params/target-page?searchParam=c_PPR"]'
    )
    await revealC.waitFor({ timeout: 5_000 })
    await act(
      async () => {
        await revealC.click()
      },
      // This should not issue a new request for the page segment, because
      // search params are not included in the PPR shell. So we can reuse
      // the shell we fetched for `searchParam=a`.
      { includes: 'target-page-with-search-param', block: 'reject' }
    )

    // Navigate to one of the links.
    const linkC = browser.locator('a[href="/search-params/target-page?searchParam=c_PPR"]')
    await linkC.waitFor({ timeout: 5_000 })
    await act(
      async () => {
        await linkC.click()
      },
      // The search param streams in on navigation
      {
        includes: 'Search param: c_PPR',
      }
    )
    const result = browser.locator('#target-page-with-search-param')
    await result.waitFor({ timeout: 5_000 })
    await expect(result).toHaveText('Search param: c_PPR')
  })

  test('when fully prefetching, includes the search params in the cache key', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/search-params', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // This link uses prefetch={true} to fetch the entire page, including the
    // search param `b_full`.
    const revealB = browser.locator(
      'input[data-link-accordion="/search-params/target-page?searchParam=b_full"]'
    )
    await revealB.waitFor({ timeout: 5_000 })
    await act(
      async () => {
        await revealB.click()
      },
      // The response will include the entire page, including the search param.
      {
        includes: 'Search param: b_full',
      }
    )

    // Prefetch only the shell for a different search param. This must fetch a
    // new shell, because the entry for `searchParam=b_full` is a full prefetch
    // that includes the search param.
    const revealA = browser.locator(
      'input[data-link-accordion="/search-params/target-page?searchParam=a_PPR"]'
    )
    await revealA.waitFor({ timeout: 5_000 })
    await act(
      async () => {
        await revealA.click()
      },
      // The response will include a shell of the page, but nothing that is
      // based on the search param.
      { includes: 'target-page-with-search-param' }
    )

    // Fully prefetch a different link. This must issue a new request because
    // we haven't fetched this particular search param before.
    // TODO: As a future optimization, if a navigation to this link occurs
    // before the prefetch completes, we could render the PPR shell in
    // the meantime, since it contains no search params. This would effectively
    // be a "per-segment fallback".
    const revealD = browser.locator(
      'input[data-link-accordion="/search-params/target-page?searchParam=d_full"]'
    )
    await revealD.waitFor({ timeout: 5_000 })
    await act(
      async () => {
        await revealD.click()
      },
      // The response will include the entire page, including the search param.
      { includes: 'Search param: d_full' }
    )

    // Navigate to one of the fully prefetched links.
    const linkD = browser.locator('a[href="/search-params/target-page?searchParam=d_full"]')
    await linkD.waitFor({ timeout: 5_000 })
    await act(
      async () => {
        await linkD.click()
        const result = browser.locator('#target-page-with-search-param')
        await result.waitFor({ timeout: 5_000 })
        await expect(result).toHaveText('Search param: d_full')
      },
      // No requests should be issued, because the page was fully prefetched.
      'no-requests'
    )
  })

  test('stores prefetched data by its rewritten search params, not the original ones', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/search-params', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    const revealLinkThatRewritesToANewSearchParam = browser.locator(
      'input[data-link-accordion="/search-params/target-page?searchParam=rewritesToANewSearchParam"]'
    )
    await revealLinkThatRewritesToANewSearchParam.waitFor({ timeout: 5_000 })
    const revealLinkThatAlsoRewritesToThatSameSearchParam = browser.locator(
      'input[data-link-accordion="/search-params/target-page?searchParam=alsoRewritesToThatSameSearchParam"]'
    )
    await revealLinkThatAlsoRewritesToThatSameSearchParam.waitFor({ timeout: 5_000 })
    await act(
      async () => {
        await revealLinkThatRewritesToANewSearchParam.click()
      },
      {
        includes: 'Search param: rewrittenSearchParam',
      }
    )

    // This should not fetch the page data again, because it was rewritten to
    // the same page.
    await act(
      async () => {
        await revealLinkThatAlsoRewritesToThatSameSearchParam.click()
      },
      {
        includes: 'Search param: rewrittenSearchParam',
        block: 'reject',
      }
    )

    // However, fetching any other search param value does a new fetch
    const revealB = browser.locator(
      'input[data-link-accordion="/search-params/target-page?searchParam=b_full"]'
    )
    await revealB.waitFor({ timeout: 5_000 })
    await act(
      async () => {
        await revealB.click()
      },
      {
        includes: 'Search param: b_full',
      }
    )
  })

  test('handles rewrites to the same page but with different search params', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/search-params', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Make sure HTML streaming finishes, so that we don't get
    // multiple `<div id="greeting">` elements in the document when we navigate
    // TODO: this seems like it should be handled by waitForHydration?
    await expect(async () => {
      const greeting = browser.locator('#greeting')
      expect(await greeting.isVisible()).toBe(true)
      expect(await greeting.textContent()).toEqual('Greeting (from search params): (none)')
    }).toPass({ timeout: 3_000 })

    // This link rewrites to the current page, but with a search param that
    // causes a greeting to be rendered.
    const revealLink = browser.locator('input[data-link-accordion="/search-params-with-greeting"]')
    await revealLink.waitFor({ timeout: 5_000 })
    await act(
      async () => {
        await revealLink.click()
      },
      {
        includes: 'Greeting (from search params): hello',
      }
    )

    // Clicking the link should update the greeting
    const link = browser.locator('a[href="/search-params-with-greeting"]')
    await link.waitFor({ timeout: 5_000 })
    await act(async () => {
      await link.click()
    }, 'no-requests')

    await expectText(browser, '#greeting', 'Greeting (from search params): hello')
  })

  // FIXME: search params seem to be dropped from the resume render when deployed
  if (!isNextDeploy) {
    test('handles rewrites to the same page but with no search params', async ({ browser }) => {
      let act!: RouterAct
      await openPage(browser, next, '/search-params-with-greeting', {
        beforePageLoad(page) {
          act = createRouterAct(page)
        },
      })

      // Make sure HTML streaming finishes, so that we don't get
      // multiple `<div id="greeting">` elements in the document when we navigate
      // TODO: this seems like it should be handled by waitForHydration?
      await expect(async () => {
        const greeting = browser.locator('#greeting')
        expect(await greeting.isVisible()).toBe(true)
        expect(await greeting.textContent()).toEqual('Greeting (from search params): hello')
      }).toPass({ timeout: 3_000 })

      // This link rewrites to same target pathname as the current page, but with
      // an internal search param removed
      const revealLink = browser.locator(
        'input[data-link-accordion="/search-params-with-no-greeting"]'
      )
      await revealLink.waitFor({ timeout: 5_000 })
      await act(
        async () => {
          await revealLink.click()
        },
        {
          includes: 'Greeting (from search params): (none)',
        }
      )

      // Clicking the link should remove the greeting
      const link = browser.locator('a[href="/search-params-with-no-greeting"]')
      await link.waitFor({ timeout: 5_000 })
      await act(async () => {
        await link.click()
      }, 'no-requests')
      await expectText(browser, '#greeting', 'Greeting (from search params): (none)')
    })
  }
})
