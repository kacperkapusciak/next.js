// Ported from test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-prefetch.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

function observeNodeAppearances(browser: Browser, ids: string[]) {
  // Record whether each Suspense fallback ever enters the DOM during the
  // upcoming navigation. We inspect added nodes rather than the live DOM, so
  // a fallback that's added and then quickly replaced is still caught.
  type SeenCounts = Record<string, number>
  type ObservedWindow = Window & { __seenNodes?: SeenCounts }

  const observe = () =>
    browser.evaluate((ids: string[]) => {
      const seen: SeenCounts = Object.fromEntries(ids.map((id) => [id, 0]))

      ;(window as ObservedWindow).__seenNodes = seen
      const check = (node: Node) => {
        if (!(node instanceof Element)) {
          return
        }
        for (const id of ids) {
          if (node.id === id || node.querySelector(`#${id}`)) {
            seen[id] += 1
          }
        }
      }
      new MutationObserver((records) => {
        records.forEach((record) => record.addedNodes.forEach(check))
      }).observe(document.body, { childList: true, subtree: true })
      return null
    }, ids)

  const getResult = async () => {
    const seen = await browser.evaluate(() => (window as ObservedWindow).__seenNodes ?? null)
    if (!seen) {
      throw new Error('Must call observe() before calling getResult()')
    }
    return seen
  }

  return { observe, getResult }
}

test.describe('cache-components-dev-streaming', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-prefetch.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('does not show a Suspense fallback for runtime-prefetchable content on a client navigation', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    // Record whether each Suspense fallback ever enters the DOM during the
    // upcoming navigation. We inspect added nodes rather than the live DOM, so
    // a fallback that's added and then quickly replaced is still caught.
    const fallbackObserver = observeNodeAppearances(browser, [
      'runtime-fallback',
      'dynamic-fallback',
    ])
    await fallbackObserver.observe()

    await browser.locator('a[href="/runtime-prefetch"]').click()

    // Wait for the navigation to fully settle.
    await expect(browser.locator('#runtime')).toHaveText('runtime content')
    await expect(browser.locator('#dynamic')).toHaveText('dynamic content')

    const appearanceCounts = await fallbackObserver.getResult()
    // The runtime-prefetchable content was resolved before the response started
    // streaming, so its fallback was never rendered; the dynamic content's
    // fallback was.
    expect(appearanceCounts).toEqual({
      'runtime-fallback': 0,
      'dynamic-fallback': 1,
    })
  })

  test.describe('partial prefetching', () => {
    test('does not show a Suspense fallback for session data on a client navigation (auto prefetch)', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')

      // Record whether each Suspense fallback ever enters the DOM during the
      // upcoming navigation.
      const fallbackObserver = observeNodeAppearances(browser, [
        'session-fallback',
        'dynamic-fallback',
      ])
      await fallbackObserver.observe()

      await browser.locator('a[href="/partial-prefetching/session-data"]').click()

      // Wait for the navigation to fully settle.
      await expect(browser.locator('#session-data')).toHaveText('session content')
      await expect(browser.locator('#dynamic-data')).toHaveText('dynamic content')

      const appearanceCounts = await fallbackObserver.getResult()
      // The runtime shell was resolved before the response started
      // streaming, so its fallback was never rendered; the dynamic content's
      // fallback was.
      expect(appearanceCounts).toEqual({
        'session-fallback': 0,
        'dynamic-fallback': 1,
      })
    })

    // TODO(app-shells): for some reason we can't observe the fallback here
    // even though all the stream unblocking logic seems to work as intended.
    // NOTE: Deliberately doesn't use `test.fail` because it's too coarse-grained
    // and we want to document existing behavior.
    test('[FAILING] shows a Suspense fallback for session data on a client navigation when `ensureStatic = "shell"` is set (auto prefetch)', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')

      // Record whether each Suspense fallback ever enters the DOM during the
      // upcoming navigation.
      const fallbackObserver = observeNodeAppearances(browser, [
        'session-fallback',
        'dynamic-fallback',
      ])
      await fallbackObserver.observe()

      await browser.locator('a[href="/partial-prefetching/session-data-ensure-static"]').click()

      // Wait for the navigation to fully settle.
      await expect(browser.locator('#session-data')).toHaveText('session content')
      await expect(browser.locator('#dynamic-data')).toHaveText('dynamic content')

      const appearanceCounts = await fallbackObserver.getResult()
      expect(appearanceCounts).toEqual({
        // 'session-fallback': 1, // FAILING: expected behavior, doesn't currently work
        'session-fallback': 0,
        'dynamic-fallback': 1,
      })
    })

    // TODO(app-shells): for some reason we can't observe the fallback here
    // even though all the stream unblocking logic seems to work as intended.
    // NOTE: Deliberately doesn't use `test.fail` because it's too coarse-grained
    // and we want to document existing behavior.
    test('[FAILING] shows a Suspense fallback for link data on a client navigation (auto prefetch)', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')

      // Record whether each Suspense fallback ever enters the DOM during the
      // upcoming navigation.
      const fallbackObserver = observeNodeAppearances(browser, [
        'session-fallback',
        'link-fallback',
        'dynamic-fallback',
      ])
      await fallbackObserver.observe()

      await browser.locator('a[href="/partial-prefetching/link-data?prefetch=auto"]').click()

      // Wait for the navigation to fully settle.
      await expect(browser.locator('#link-data')).toHaveText('link content')
      await expect(browser.locator('#dynamic-data')).toHaveText('dynamic content')

      const appearanceCounts = await fallbackObserver.getResult()
      expect(appearanceCounts).toEqual({
        'session-fallback': 0,
        // 'link-fallback': 1, // FAILING: expected behavior, doesn't currently work
        'link-fallback': 0,
        'dynamic-fallback': 1,
      })
    })
  })
})
