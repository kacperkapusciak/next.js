// Ported from test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-private-cache.test.ts
// Sandbox: fresh
import { setTimeout as waitFor } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function expectDateString(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await expect(element).toBeVisible()
  expect(Date.parse((await element.textContent()) ?? '')).not.toBe(NaN)
}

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

  const getResult = async (): Promise<SeenCounts> => {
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
      'test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-private-cache.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('shows the private-cache fallback on a cold client navigation but not on a warm one', async ({
    browser,
  }) => {
    // Uses a runtime-prefetch route, whose cached content belongs to the
    // runtime shell stage. On a warm navigation the client defers revealing
    // the response (via `_revealAfter`) until the server has flushed the shell,
    // so the content arrives with the shell and the fallback isn't shown.
    await openPage(browser, next, '/')

    // Cold navigation: the cache misses and fills in the background, so the
    // fallback is shown until the content streams in.
    await browser.locator('a[href="/use-cache-private-runtime-prefetch"]').first().click()
    await expect(browser.locator('#private-fallback').first()).toHaveText('Loading...')
    await expectDateString(browser, '#private')

    // Wait for the background write to settle so the next navigation hits the
    // warm entry instead of racing a pending write.
    await waitFor(2000)

    // Hard-reload home so the first navigation below is a fresh, unknown-route
    // nav. An unknown route has no prior cache entry, so the server sends the
    // content inline in the seed (rather than the dynamic-only delta a known
    // route gets), and that inline reveal is gated on `_revealAfter` too, so
    // even this first nav delivers the content with the shell. Later iterations
    // navigate via back()/forward, exercising the known-route deferred-RSC
    // path.
    await browser.goto(new URL('/', next.url).href)

    // Warm navigation: record whether the fallback ever enters the DOM during
    // the navigation, even briefly. It shouldn't, since the warm content is
    // delivered with the shell.
    const fallbackObserver = observeNodeAppearances(browser, ['private-fallback'])

    await fallbackObserver.observe()

    // Regression test for a rare client-side race the `_revealAfter` gate
    // fixes. The Flight client decodes the response incrementally, so before
    // the gate React Fiber could occasionally commit the fallback before the
    // children's row was processed, even though the warm content is delivered
    // with the shell. Deferring the reveal until `_revealAfter` settles means
    // the children are decoded by the time React reads them, so the fallback no
    // longer appears. The race was timing-dependent, so a single navigation
    // would catch a regression only by luck; we repeat the warm navigation many
    // times and assert the fallback never enters the DOM.
    for (let i = 0; i < 100; i++) {
      await browser.locator('a[href="/use-cache-private-runtime-prefetch"]').first().click()
      await expectDateString(browser, '#private')
      await browser.back()
    }

    const appearanceCounts = await fallbackObserver.getResult()
    expect(appearanceCounts).toEqual({
      'private-fallback': 0,
    })
  })
})
