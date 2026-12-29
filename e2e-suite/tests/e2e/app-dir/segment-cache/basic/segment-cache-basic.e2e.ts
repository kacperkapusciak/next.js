// Ported from test/e2e/app-dir/segment-cache/basic/segment-cache-basic.test.ts
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../../support/router-act.ts'
import { element } from '../../element.util.ts'

/** `innerHTML()` of the element, once it is visible. */
async function innerHTML(browser: Browser, selector: string) {
  await element(browser, selector)
  return browser.evaluate((target: string) => document.querySelector(target)!.innerHTML, selector)
}

test.describe('segment cache (basic tests)', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/basic/segment-cache-basic.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())
  if (isNextDev) {
    test('ppr is disabled', () => {})
    return
  }

  test('preserves per-segment prefetching after a dynamic navigation', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/same-page-nav', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    const navigationButton = await element(
      browser,
      'button[data-router-push="/partially-static/target-page"]'
    )
    await act(async () => navigationButton.click(), {
      includes: 'Dynamic page',
    })

    // The route still supports per-segment prefetching after a dynamic
    // navigation, so this issues a per-segment prefetch instead of a
    // loading-boundary prefetch.
    const prefetchButton = await element(
      browser,
      'button[data-router-prefetch="/partially-static/target-page?query=1"]'
    )
    await act(async () => prefetchButton.click(), {
      includes: 'Static layout',
      kind: 'static',
    })
  })

  test('navigate before any data has loaded into the prefetch cache', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    await act(
      async () => {
        // Reveal the link to trigger a prefetch, but block the responses.
        const link = await act(async () => {
          const reveal = await element(browser, 'input[type="checkbox"]')
          await reveal.click()
          return await element(browser, 'a')
        }, 'block')

        // While the prefetches are blocked, navigate to the test page.
        await act(
          async () => {
            // Navigate to the test page
            await link.click()
          },
          {
            includes: 'Dynamic in nav',
          }
        )

        // The static and dynamic content appears simultaneously because everything
        // was fetched as part of the same navigation request.
        expect(await innerHTML(browser, '#nav')).toBe(
          '<div><div data-streaming-text-static="Static in nav">Static in nav</div><div data-streaming-text-dynamic="Dynamic in nav">Dynamic in nav</div></div>'
        )
      },
      // Although the blocked prefetches are allowed to continue when we exit
      // the outer `act` scope, they were canceled when we navigated to the new
      // page. So there should be no additional requests in the outer
      // `act` scope.
      'no-requests'
    )
  })

  test('navigate with prefetched data', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Reveal the link to trigger a prefetch, but block the responses.
    const link = await act(async () => {
      const reveal = await element(browser, 'input[type="checkbox"]')
      await reveal.click()
      return await element(browser, 'a')
    })

    // Navigate to the test page
    await act(
      async () => {
        await link.click()

        // Because we haven't exited the `act` scope yet, no new data has been
        // received, but we're still able to immediately render the static
        // content because it was prefetched.
        expect(await innerHTML(browser, '#nav')).toBe(
          '<div><div data-streaming-text-static="Static in nav">Static in nav</div><div>Loading... [Dynamic in nav]</div></div>'
        )
      },
      // The dynamic data streams in after the loading state
      { includes: 'Dynamic in nav' }
    )

    await element(browser, '[data-streaming-text-dynamic="Dynamic in nav"]')
    expect(await innerHTML(browser, '#nav')).toBe(
      '<div><div data-streaming-text-static="Static in nav">Static in nav</div><div data-streaming-text-dynamic="Dynamic in nav">Dynamic in nav</div></div>'
    )
  })

  // TODO(cache-components): With `cacheComponents` enabled, this test is outdated, because
  // we no longer put the param values in the prefetched RSC response. You'd have to opt into runtime
  // prefetching for this test to pass until we ship the optimization that would mark this as fully static
  // if you don't reference any dynamic params in the server components.
  test.skip('navigate to page with lazily-generated (not at build time) static param', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/lazily-generated-params', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Reveal the link to trigger a prefetch.
    const reveal = await element(browser, 'input[type="checkbox"]')
    const link = await act(
      async () => {
        await reveal.click()
        return await element(browser, 'a')
      },
      { includes: 'target-page-with-lazily-generated-param' }
    )

    // Navigate to the test page
    await act(
      async () => {
        await link.click()

        // We should be able to render the page with the dynamic param, because
        // it is lazily generated
        expect(await innerHTML(browser, '#target-page-with-lazily-generated-param')).toBe(
          'Param: some-param-value'
        )
      },
      // No additional requests were required, because everything was prefetched
      'no-requests'
    )
  })

  test('prefetch interception route', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/interception/feed', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Reveal the link to trigger a prefetch.
    const reveal = await element(browser, 'input[type="checkbox"]')
    const link = await act(
      async () => {
        await reveal.click()
        return await element(browser, 'a')
      },
      { includes: 'intercepted-photo-page' }
    )

    // Navigate to the test page
    await act(
      async () => {
        await link.click()

        // The page should render immediately because it was prefetched
        expect(await innerHTML(browser, '#intercepted-photo-page')).toBe('Intercepted photo page')
      },
      // No additional requests were required, because everything was prefetched
      'no-requests'
    )
  })

  test('prefetch interception route with params', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/interception-with-params/feed', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Reveal the link to trigger a prefetch.
    const reveal = await element(browser, 'input[type="checkbox"]')
    const link = await act(
      async () => {
        await reveal.click()
        return await element(browser, 'a')
      },
      { includes: 'intercepted-photo-page' }
    )

    // Navigate to the test page
    await act(
      async () => {
        await link.click()

        // The page should render immediately because it was prefetched
        expect(await innerHTML(browser, '#intercepted-photo-page')).toBe(
          'Intercepted photo page for id "1"'
        )
      },
      // No additional requests were required, because everything was prefetched
      'no-requests'
    )
  })

  test('skips dynamic request if prefetched data is fully static', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/fully-static', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Reveal the link to trigger a prefetch.
    const reveal = await element(browser, 'input[type="checkbox"]')
    const link = await act(
      async () => {
        await reveal.click()
        return await element(browser, 'a[href="/fully-static/target-page"]')
      },
      { includes: 'Target' }
    )

    await act(
      async () => {
        await link.click()

        // The page should render immediately because it was prefetched.
        expect(await innerHTML(browser, '#target-page')).toBe('Target')
      },
      // No additional requests were required, because everything was prefetched
      'no-requests'
    )
  })

  test('skips static layouts during partially static navigation', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/partially-static', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    const layoutMarkerId = 'static-layout'
    const layoutMarkerContent = 'Static layout'

    // Reveal the link to trigger a prefetch.
    const reveal = await element(browser, 'input[type="checkbox"]')
    const link = await act(
      async () => {
        await reveal.click()
        return await element(browser, 'a[href="/partially-static/target-page"]')
      },
      // The static layout should not be included in the dynamic response,
      // because it was already prefetched.
      { includes: layoutMarkerContent }
    )

    await act(async () => {
      await link.click()

      // The static layout and the loading state of the dynamic page should
      // render immediately because they were prefetched.
      expect(await innerHTML(browser, `#${layoutMarkerId}`)).toBe('Static layout')
      expect(await innerHTML(browser, '#dynamic-page')).toBe('Loading...')
    }, [
      // The dynamic page is included in the dynamic response.
      { includes: 'Dynamic page' },

      // The static layout should not be included in the dynamic response,
      // because it was already prefetched.
      { includes: layoutMarkerContent, block: 'reject' },
    ])

    // The dynamic content has streamed in.
    expect(await innerHTML(browser, '#dynamic-page')).toBe('Dynamic page')
  })

  test('refreshes page segments when navigating to the exact same URL as the current location', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/same-page-nav', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    const linkWithNoHash = await element(browser, 'a[href="/same-page-nav"]')
    const linkWithHashA = await element(browser, 'a[href="/same-page-nav#hash-a"]')
    const linkWithHashB = await element(browser, 'a[href="/same-page-nav#hash-b"]')

    async function readRandomNumberFromPage() {
      const randomNumber = await element(browser, '#random-number')
      return await randomNumber.textContent()
    }

    // Navigating to the same URL should refresh the page
    const randomNumber = await readRandomNumberFromPage()
    await act(async () => {
      await linkWithNoHash.click()
    }, [
      {
        includes: 'random-number',
      },
      {
        // Only the page segments should be refreshed, not the layouts.
        // TODO: We plan to change this in the future.
        block: 'reject',
        includes: 'same-page-nav-layout',
      },
    ])
    const randomNumber2 = await readRandomNumberFromPage()
    expect(randomNumber2).not.toBe(randomNumber)

    // Navigating to a different hash should *not* refresh the page
    await act(async () => {
      await linkWithHashA.click()
    }, 'no-requests')
    expect(await readRandomNumberFromPage()).toBe(randomNumber2)

    // Navigating to the same hash again should refresh the page
    await act(
      async () => {
        await linkWithHashA.click()
      },
      {
        includes: 'random-number',
      }
    )
    const randomNumber3 = await readRandomNumberFromPage()
    expect(randomNumber3).not.toBe(randomNumber2)

    // Navigating to a different hash should *not* refresh the page
    await act(async () => {
      await linkWithHashB.click()
    }, 'no-requests')
    expect(await readRandomNumberFromPage()).toBe(randomNumber3)
  })

  test('does not throw an error when navigating to a page with a server action', async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/with-server-action', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Reveal the link to trigger a prefetch.
    const reveal = await element(browser, 'input[type="checkbox"]')
    const link = await act(
      async () => {
        await reveal.click()
        return await element(browser, 'a[href="/with-server-action/target-page"]')
      },
      { includes: 'Target' }
    )

    await act(
      async () => {
        await link.click()

        // The page should render immediately because it was prefetched, and it
        // should not throw an error.
        expect(await innerHTML(browser, '#target-page')).toBe('Target')
      },
      // No additional requests were required, because everything was prefetched
      'no-requests'
    )
  })

  test('does not cause infinite loop with cacheLife("seconds")', async ({ browser }) => {
    let requestCount = 0

    await openPage(browser, next, '/cache-life-seconds-test', {
      beforePageLoad(page) {
        page.on('request', (request) => {
          const url = request.url()
          if (url.includes('/cache-life-seconds') && url.includes('_rsc')) {
            requestCount++
          }
        })
      },
    })

    // Reveal the link to trigger a prefetch
    const reveal = await element(browser, 'input[type="checkbox"]')
    await reveal.click()

    // Wait for the link to appear
    const link = await element(browser, 'a[href="/cache-life-seconds"]')

    // Give the prefetch a moment to potentially start looping
    await setTimeout(500)

    // Check that we haven't made excessive requests during prefetch
    expect(requestCount).toBeLessThan(10)

    // Now navigate to the page to ensure it works correctly
    await link.click()

    // Wait for the page to load
    const page = await element(browser, '#cache-life-seconds-page')
    const content = await page.textContent()
    expect(content).toContain('Cache Life Seconds Page')
  })

  test('can handle circular references in client component props', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Reveal the link to trigger a prefetch.
    const link = await act(
      async () => {
        await (await element(browser, 'input[data-link-accordion="/cycle"]')).click()
        return element(browser, 'a[href="/cycle"]')
      },
      { includes: 'testProp' }
    )

    await act(
      async () => {
        await link.click()

        // The page should render immediately because it was prefetched, and it
        // should show the resolved cycle text.
        await expect(await element(browser, '#cycle-check')).toHaveText('Cycle resolved')
      },
      // No additional requests were required, because everything was
      // prefetched.
      'no-requests'
    )
  })
})
