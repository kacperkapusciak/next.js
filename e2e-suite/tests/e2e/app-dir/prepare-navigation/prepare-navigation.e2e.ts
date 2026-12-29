// Ported from test/e2e/app-dir/prepare-navigation/prepare-navigation.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate, forceGateLazy } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'

test.describe('router.experimental_prepare', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/prepare-navigation/prepare-navigation.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())
  test.beforeEach(() => forceGateLazy(next, 'prepareNavigation'))

  // The warning is development-only.
  test(
    'warns when a prepared navigation is committed more than once',
    { skip: forceGate('dev') },
    async ({ browser }) => {
      await openPage(browser, next, '/', { recordLogs: true })
      await browser.locator('button[data-prepare="/target"]').click()
      await browser.locator('button[data-commit-push="/target"]').click()
      await browser.locator('#target-dynamic').waitFor({ timeout: 10_000 })

      await browser.locator('button[data-commit-push="/target"]').click()
      await expect
        .poll(async () => (await browserLogs(browser)).map((log) => log.message).join('\n'), {
          timeout: 3_000,
        })
        .toContain('The prepared navigation to "/target" was already committed.')
    }
  )

  // These tests assert on router requests, including prefetches.
  test.describe('requests', { skip: forceGate('prefetching') }, () => {
    async function startBrowser(browser: Browser) {
      let act!: RouterAct
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          act = createRouterAct(page)
        },
      })
      return act
    }

    async function getPathname(browser: Browser) {
      return new URL(await browser.url()).pathname
    }

    async function getHistoryLength(browser: Browser) {
      return browser.evaluate(() => window.history.length)
    }

    async function click(browser: Browser, selector: string) {
      await browser.locator(selector).click()
    }

    // Prefetch the /target route, so the router knows its route tree.
    async function prefetchTarget(browser: Browser, act: RouterAct) {
      await act(
        async () => {
          await click(browser, 'input[data-link-accordion="/target"]')
          await browser.locator('a[href="/target"]').first().waitFor({ timeout: 5_000 })
        },
        { includes: 'Target page' }
      )
      // Hide the link again so it can't trigger more prefetches.
      await click(browser, 'input[data-link-accordion="/target"]')
    }

    async function prepareTarget(browser: Browser, act: RouterAct) {
      await act(() => click(browser, 'button[data-prepare="/target"]'), {
        includes: 'Dynamic content for /target',
      })
    }

    async function expectTargetRendered(browser: Browser) {
      const targetDynamic = browser.locator('#target-dynamic').first()
      await targetDynamic.waitFor({ timeout: 10_000 })
      await expect(targetDynamic).toHaveText('Dynamic content for /target')
      expect(await getPathname(browser)).toBe('/target')
    }

    async function expectText(browser: Browser, selector: string, text: string) {
      const element = browser.locator(selector).first()
      await element.waitFor({ timeout: 5_000 })
      await expect(element).toHaveText(text)
    }

    test('preparing a navigation does not navigate', async ({ browser }) => {
      const act = await startBrowser(browser)
      await prefetchTarget(browser, act)
      const historyLength = await getHistoryLength(browser)

      await prepareTarget(browser, act)

      expect(await getPathname(browser)).toBe('/')
      await expectText(browser, '#hub-a', 'Hub A')
      expect(await browser.locator('#target-shell').isVisible()).toBe(false)
      expect(await getHistoryLength(browser)).toBe(historyLength)
    })

    test('committing with push reuses the prepared data and preserves the hash', async ({
      browser,
    }) => {
      const act = await startBrowser(browser)
      await prefetchTarget(browser, act)
      const historyLength = await getHistoryLength(browser)
      await act(() => click(browser, 'button[data-prepare="/target#target-shell"]'), {
        includes: 'Dynamic content for /target',
      })

      // The dynamic stale time is 0, so a regular navigation would refetch the
      // page. The commit reuses the prepared data regardless.
      await act(
        () => click(browser, 'button[data-commit-push="/target#target-shell"]'),
        'no-requests'
      )

      await expectTargetRendered(browser)
      expect(new URL(await browser.url()).hash).toBe('#target-shell')
      expect(await getHistoryLength(browser)).toBe(historyLength + 1)
    })

    test('committing with replace reuses the prepared data', async ({ browser }) => {
      const act = await startBrowser(browser)
      await prefetchTarget(browser, act)
      const historyLength = await getHistoryLength(browser)
      await prepareTarget(browser, act)

      await act(() => click(browser, 'button[data-commit-replace="/target"]'), 'no-requests')

      await expectTargetRendered(browser)
      expect(await getHistoryLength(browser)).toBe(historyLength)
    })

    test('committing while the prepared request is in flight reuses it', async ({ browser }) => {
      const act = await startBrowser(browser)
      await prefetchTarget(browser, act)

      // Clicking fires pointerdown (prepare) and then click (commit) in the same
      // scope. `act` withholds responses until the scope exits, so the commit
      // happens before the prepared response arrives. If the commit issued its
      // own request, the dynamic content would appear in two responses, which
      // fails the assertion.
      await act(() => click(browser, 'a[data-prepare-link="/target"]'), {
        includes: 'Dynamic content for /target',
      })

      await expectTargetRendered(browser)
    })

    test('committing while the prepared request is in flight reuses it, for a route that was not prefetched', async ({
      browser,
    }) => {
      const act = await startBrowser(browser)

      // Same as above, except the router doesn't know the route yet, so
      // nothing is in the BFCache when the commit starts. The commit takes
      // over the prepared request instead.
      await act(() => click(browser, 'a[data-prepare-link="/target"]'), {
        includes: 'Dynamic content for /target',
      })

      await expectTargetRendered(browser)
    })

    test('a refresh while preparing a route that was not prefetched invalidates the prepared data', async ({
      browser,
    }) => {
      const act = await startBrowser(browser)

      // The refresh happens before the prepared response arrives.
      await act(
        async () => {
          await click(browser, 'button[data-prepare="/target"]')
          await click(browser, 'button[data-refresh]')
        },
        { includes: 'Hub A' }
      )

      await act(() => click(browser, 'button[data-commit-push="/target"]'), {
        includes: 'Dynamic content for /target',
      })

      await expectTargetRendered(browser)
    })

    test('committing a navigation to a route that was not prefetched', async ({ browser }) => {
      const act = await startBrowser(browser)

      // Without a prefetch, preparing the navigation also discovers the route.
      await prepareTarget(browser, act)
      expect(await getPathname(browser)).toBe('/')

      await act(() => click(browser, 'button[data-commit-push="/target"]'), 'no-requests')

      await expectTargetRendered(browser)
    })

    for (const { method, href } of [
      { method: 'push', href: '/static-target' },
      { method: 'replace', href: '/static-target' },
      { method: 'push', href: '/static-target#static-target' },
      { method: 'replace', href: '/static-target#static-target' },
    ]) {
      test(`committing with ${method} reuses a completed preparation of ${href}`, async ({
        browser,
      }) => {
        const act = await startBrowser(browser)
        const historyLength = await getHistoryLength(browser)

        await act(() => click(browser, `button[data-prepare="${href}"]`), {
          includes: 'Static target page',
        })
        expect(await getPathname(browser)).toBe('/')

        await act(() => click(browser, `button[data-commit-${method}="${href}"]`), 'no-requests')

        await expectText(browser, '#static-target', 'Static target page')
        expect(await browser.evaluate(() => location.pathname + location.hash)).toBe(href)
        expect(await getHistoryLength(browser)).toBe(historyLength + (method === 'push' ? 1 : 0))
      })
    }

    test('commits the prepared URL when a sibling route pattern was prefetched', async ({
      browser,
    }) => {
      const act = await startBrowser(browser)
      await act(() => click(browser, 'input[data-link-accordion="/static-param/a"]'), {
        includes: 'Static param a',
      })
      await click(browser, 'input[data-link-accordion="/static-param/a"]')

      await act(() => click(browser, 'button[data-prepare="/static-param/b"]'), {
        includes: 'Static param b',
      })
      await act(() => click(browser, 'button[data-commit-push="/static-param/b"]'), 'no-requests')

      await expectText(browser, '#static-param', 'Static param b')
      expect(await getPathname(browser)).toBe('/static-param/b')
    })

    test('reuses a completed preparation while a replacement prefetch is pending', async ({
      browser,
    }) => {
      const act = await startBrowser(browser)
      await act(() => click(browser, 'button[data-prepare="/static-target"]'), {
        includes: 'Static target page',
      })

      await act(async () => {
        // Hold the prefetch so commit sees a pending route-cache entry.
        await act(() => click(browser, 'input[data-link-accordion="/static-target"]'), 'block')
        await act(() => click(browser, 'button[data-commit-push="/static-target"]'), 'no-requests')
      })

      await expectText(browser, '#static-target', 'Static target page')
      expect(await getPathname(browser)).toBe('/static-target')
    })

    test('a refresh invalidates a completed preparation of a static route', async ({ browser }) => {
      const act = await startBrowser(browser)
      await act(() => click(browser, 'button[data-prepare="/static-target"]'), {
        includes: 'Static target page',
      })

      await act(() => click(browser, 'button[data-refresh]'), {
        includes: 'Hub A',
      })
      await act(() => click(browser, 'button[data-commit-push="/static-target"]'), {
        includes: 'Static target page',
      })

      await expectText(browser, '#static-target', 'Static target page')
      expect(await getPathname(browser)).toBe('/static-target')
    })

    test('a regular navigation does not reuse an expired prepared route', async ({ browser }) => {
      const act = await startBrowser(browser)
      await act(() => click(browser, 'button[data-prepare="/static-target"]'), {
        includes: 'Static target page',
      })

      await act(() => click(browser, 'button[data-push="/static-target"]'), {
        includes: 'Static target page',
      })

      await expectText(browser, '#static-target', 'Static target page')
      expect(await getPathname(browser)).toBe('/static-target')
    })

    test('a regular navigation does not reuse prepared data', async ({ browser }) => {
      const act = await startBrowser(browser)
      await prefetchTarget(browser, act)
      await prepareTarget(browser, act)

      // Only the commit ignores the stale time. A regular navigation to the
      // same route refetches the stale data.
      await act(() => click(browser, 'button[data-push="/target"]'), {
        includes: 'Dynamic content for /target',
      })

      await expectTargetRendered(browser)
    })

    test('a refresh between prepare and commit invalidates the prepared data', async ({
      browser,
    }) => {
      const act = await startBrowser(browser)
      await prefetchTarget(browser, act)
      await prepareTarget(browser, act)

      await act(() => click(browser, 'button[data-refresh]'), {
        includes: 'Hub A',
      })

      await act(() => click(browser, 'button[data-commit-push="/target"]'), {
        includes: 'Dynamic content for /target',
      })

      await expectTargetRendered(browser)
    })

    test('can commit after navigating elsewhere', async ({ browser }) => {
      const act = await startBrowser(browser)
      await prefetchTarget(browser, act)
      await prepareTarget(browser, act)

      await act(() => click(browser, 'button[data-push="/hub-b"]'), {
        includes: 'Hub B',
      })
      await expectText(browser, '#hub-b', 'Hub B')

      // The prepared segments are keyed by their own route, not by the page the
      // navigation was prepared from, so they're still reused.
      await act(() => click(browser, 'button[data-commit-push="/target"]'), 'no-requests')

      await expectTargetRendered(browser)
    })

    test('a prepared navigation that redirects does not navigate', async ({ browser }) => {
      const act = await startBrowser(browser)
      const historyLength = await getHistoryLength(browser)

      // The redirect is followed, so there's no target content to match on;
      // only assert that the request was made.
      await act(() => click(browser, 'button[data-prepare="/redirect-target"]'))

      expect(await getPathname(browser)).toBe('/')
      await expectText(browser, '#hub-a', 'Hub A')
      expect(await getHistoryLength(browser)).toBe(historyLength)
    })

    test('committing a prepared navigation more than once has no effect', async ({ browser }) => {
      const act = await startBrowser(browser)
      await prefetchTarget(browser, act)
      const historyLength = await getHistoryLength(browser)
      await prepareTarget(browser, act)

      await act(() => click(browser, 'button[data-commit-push="/target"]'), 'no-requests')
      await expectTargetRendered(browser)
      expect(await getHistoryLength(browser)).toBe(historyLength + 1)

      await act(() => click(browser, 'button[data-commit-push="/target"]'), 'no-requests')
      await act(() => click(browser, 'button[data-commit-replace="/target"]'), 'no-requests')

      await expectTargetRendered(browser)
      expect(await getHistoryLength(browser)).toBe(historyLength + 1)
    })
  })
})
