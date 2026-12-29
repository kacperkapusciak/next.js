// Ported from test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-short-expire-cache.test.ts
// Sandbox: fresh
import { setTimeout as waitFor } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

/** The text of a visible element, which has to be a date. */
async function readDateString(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  const text = (await element.textContent()) ?? ''
  expect(Date.parse(text)).not.toBe(NaN)
  return text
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
      'test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-short-expire-cache.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('shows the short-expire-cache fallback on a cold client navigation but not on a warm one', async ({
    browser,
  }) => {
    // A public `'use cache'` with an explicit short `expire` (`cacheLife({
    // expire: 0 })`) is a runtime-prefetch route here, so its cached content
    // belongs to the runtime shell stage. On a warm navigation the dev minimum
    // retention keeps the entry available, and the client defers revealing the
    // response until the shell has flushed, so the content arrives with the
    // shell and the fallback isn't shown - just like a private cache.
    await openPage(browser, next, '/')

    // Cold navigation: the cache misses and fills in the background, so the
    // fallback is shown until the content streams in.
    await browser.locator('a[href="/use-cache-expire-zero/nav"]').first().click()
    await expect(browser.locator('#expire-zero-fallback').first()).toHaveText('Loading...')
    await readDateString(browser, '#expire-zero')

    // Wait for the background write to settle so the next navigation hits the
    // warm entry instead of racing a pending write.
    await waitFor(2000)

    // Hard-reload home so the warm navigation below starts from a fresh page.
    await openPage(browser, next, '/', { waitHydration: false })

    // Warm navigation: record whether the fallback ever enters the DOM. It
    // shouldn't, since the retained entry is delivered with the shell. (The
    // client-side reveal race that this delivery relies on is covered by the
    // private-cache test, so we don't repeat its stress loop here.)
    const fallbackObserver = observeNodeAppearances(browser, ['expire-zero-fallback'])

    await fallbackObserver.observe()

    await browser.locator('a[href="/use-cache-expire-zero/nav"]').first().click()
    await readDateString(browser, '#expire-zero')

    const appearanceCounts = await fallbackObserver.getResult()
    expect(appearanceCounts).toEqual({
      'expire-zero-fallback': 0,
    })
  })

  test('serves a short-expire cache warm on reload and converges to a fresh value', async ({
    browser,
  }) => {
    await openPage(browser, next, '/use-cache-expire-zero/reload', {
      waitHydration: false,
      // Do not wait for "load"; inspect the page as it streams in.
      waitUntil: 'commit',
    })

    // Cold load: the cache misses, so the fallback streams first, and the
    // generated value streams in once generation completes. The value is a
    // dynamic hole (real `expire: 0`), so it streams in after the shell.
    await expect(browser.locator('#expire-zero-fallback').first()).toHaveText('Loading...')
    const coldValue = await readDateString(browser, '#expire-zero')

    // Warm reload: the dev minimum retention keeps the short-expire entry, so
    // the reload serves the previously cached value fast instead of
    // regenerating it. A background revalidation regenerates a fresh entry for
    // the next reload (asserted below). We wait for the streamed-in element
    // without waiting for "load", so no retry is needed.
    await livePage().reload({ waitUntil: 'commit' })
    expect(await readDateString(browser, '#expire-zero')).toBe(coldValue)

    // That warm read re-warmed a fresh entry in the background, so a later read
    // converges to the new value. More than one read is needed, because the
    // regeneration that the previous one started has not been written yet. The
    // reads go over HTTP instead of through the browser: the value is
    // server-rendered, so a plain request observes the same cache state, while
    // a dev page reload would spend seconds downloading and evaluating the dev
    // bundle and keep the retry from fitting in its budget.
    await expect(async () => {
      const response = await fetch(next.url + '/use-cache-expire-zero/reload')
      const value = cheerio.load(await response.text())('#expire-zero')

      // Without this the assertion below would accept the empty string that a
      // missing element yields.
      expect(value.length).toBe(1)
      expect(value.text()).not.toBe(coldValue)
    }).toPass({ timeout: 3000 })
  })
})
