// Ported from test/e2e/app-dir/use-cache-after-uncached-io/use-cache-after-uncached-io.test.ts
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

// Deploy mode exclusion: This suite asserts local CLI or runtime logs that deployments do not expose.
// reads cli logs
test.describe('use cache called after tasky uncached IO', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/use-cache-after-uncached-io/use-cache-after-uncached-io.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Prefetching is disabled in dev.
  test(
    'does not store an incomplete cache entry in the cache handler',
    { skip: forceGate('prefetching') },
    async ({ browser }) => {
      // This is a regression test against for a bug:
      // https://github.com/vercel/next.js/issues/96339
      // If a cache read was initiated after the prerender was aborted (due to tasky IO),
      // we'd try filling the cache, immediately abort the fill (because it was tied to
      // renderSignal, which was already aborted), and then save the empty cache entry,
      // effectively poisoning future reads of that cache.

      // Revalidate /uses-cache (and, just to be safe, the cache that it references)
      // so that we have a fresh prerender we can assert on
      await fetch(next.url + '/revalidate-uses-cache', { method: 'POST' })

      let act!: ReturnType<typeof createRouterAct>
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          act = createRouterAct(page)
        },
      })

      // Prefetch the page, triggering a fresh prerender
      await act(async () => {
        await browser.locator('input[data-link-accordion="/uses-cache"]').click()
      }, [
        {
          // Sanity check: the prefetch should not include the cache
          includes: 'cached-data',
          block: 'reject',
        },
      ])

      // Wait for the call to the "use cache" function to finish.
      // Before the bugfix, reading the cache would result in an incorrect value
      // being stored in the cache handler, so we need to make sure the cache
      // is finished before we proceed.
      await expect(async () => {
        expect(await next.get<string>('cliOutput')).toContain('after-cache-read')
      }).toPass({ timeout: 5000, intervals: [200] })
      await setTimeout(500)

      // Navigate to the page. The response should include the cache
      await act(
        async () => {
          await browser.locator('a[href="/uses-cache"]').click()
        },

        { includes: 'cached-data' }
      )

      // The bug manifested as the cache read throwing "Error: Connection closed."
      // If we can observe the cache's value, then everything is ok.
      await expect(browser.locator('#data')).toHaveText(/cached-data: \d+/)
    }
  )

  test('resolves in dev', { skip: forceGate('dev') }, async ({ browser }) => {
    // There's no prefetching in dev, so the best we can do is
    // test that the cache resolves as expected.
    await openPage(browser, next, '/uses-cache')
    await expect(browser.locator('#data')).toHaveText(/cached-data: \d+/)
  })
})
