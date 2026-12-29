// Ported from test/e2e/app-dir/segment-cache/loading-boundary-prefetch-in-flight/loading-boundary-prefetch-in-flight.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createRouterAct, type RouterAct } from '../../../../../support/router-act.ts'
import { forceGate } from '../../../../../support/gate.ts'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { element } from '../segment-cache.util.ts'

// A prefetch up to a loading boundary doesn't deliver the segments below the
// boundary. A navigation that starts during that prefetch still shows the
// boundary, and gets those segments itself.
// @force-gate prefetching
test.describe(
  'navigating while a loading boundary prefetch is in flight',
  { skip: forceGate('prefetching') },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/app-dir/segment-cache/loading-boundary-prefetch-in-flight/loading-boundary-prefetch-in-flight.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('shows the loading boundary when the prefetch lands before the navigation', async ({
      browser,
    }) => {
      let act!: RouterAct
      await openPage(browser, next, '/shared', {
        beforePageLoad(p) {
          act = createRouterAct(p)
        },
      })

      await act(async () => {
        await act(
          async () => {
            // Reveal the link, and hold its prefetch.
            await act(
              async () => {
                await (
                  await element(browser, 'input[data-link-accordion="/shared/destination"]')
                ).click()
              },
              { includes: 'Loading destination...', block: true }
            )
            // Navigate while the prefetch is in flight, and hold the
            // navigation's own response.
            await (await element(browser, 'a[href="/shared/destination"]')).click()
          },
          { includes: 'Destination content', block: true }
        )

        // The prefetch has landed, but the navigation's response hasn't.
        await expect(await element(browser, '#loading')).toHaveText('Loading destination...')
      })

      await expect(await element(browser, '#destination')).toHaveText('Destination content')
      await expect(browser).toHaveTitle('Destination title', { timeout: 3_000 })
    })

    test('keeps the title when navigating twice while prefetches are in flight', async ({
      browser,
    }) => {
      let act!: RouterAct
      await openPage(browser, next, '/shared', {
        beforePageLoad(p) {
          act = createRouterAct(p)
        },
      })

      await act(async () => {
        await act(
          async () => {
            // Reveal both links, and hold their prefetches. The second link's
            // segments above the loading boundary are already on their way, so
            // its prefetch may contain nothing but its route tree. Its route
            // tree prefetch carries the same tree, so claim that one first.
            await act(async () => {
              await (
                await element(browser, 'input[data-link-accordion="/shared/destination"]')
              ).click()
              await (
                await element(browser, 'input[data-link-accordion="/shared/destination/detail"]')
              ).click()
            }, [
              { includes: '"detail"', kind: 'static' },
              { includes: 'Loading destination...', block: true },
              { includes: '"detail"', block: true },
            ])
            // Navigate twice in a row while those prefetches are in flight. The
            // second navigation starts before the first one commits. Hold the
            // second navigation's own response.
            await (await element(browser, 'a[href="/shared/destination"]')).click()
            await (await element(browser, 'a[href="/shared/destination/detail"]')).click()
          },
          { includes: 'Detail content', block: true }
        )
      })

      await expect(await element(browser, '#detail')).toHaveText('Detail content')
      await expect(browser).toHaveTitle('Detail title', { timeout: 3_000 })
    })
  }
)
