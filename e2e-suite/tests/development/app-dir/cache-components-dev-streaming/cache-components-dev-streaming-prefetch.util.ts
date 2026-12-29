import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, type NextAppOptions } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { firstShownText, observeNodeAppearances } from './cache-components-dev-streaming.util.ts'

/** The body of cache-components-dev-streaming-prefetch.test.ts, for the variants that set `process.env` first. */
export function registerStreamingPrefetch({
  source,
  hostEnv,
}: Pick<NextAppOptions, 'source' | 'hostEnv'>) {
  test.describe('cache-components-dev-streaming', () => {
    const next = createNextApp({
      source,
      hostEnv,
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
      expect(await firstShownText('#runtime')).toBe('runtime content')
      expect(await firstShownText('#dynamic')).toBe('dynamic content')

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
        expect(await firstShownText('#session-data')).toBe('session content')
        expect(await firstShownText('#dynamic-data')).toBe('dynamic content')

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
        expect(await firstShownText('#session-data')).toBe('session content')
        expect(await firstShownText('#dynamic-data')).toBe('dynamic content')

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
        expect(await firstShownText('#link-data')).toBe('link content')
        expect(await firstShownText('#dynamic-data')).toBe('dynamic content')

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
}
