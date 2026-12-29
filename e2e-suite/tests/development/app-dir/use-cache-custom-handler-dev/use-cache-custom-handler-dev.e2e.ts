// Ported from test/development/app-dir/use-cache-custom-handler-dev/use-cache-custom-handler-dev.test.ts
// Sandbox: fresh
import { setTimeout as waitFor } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { livePage } from '../../../../support/live-page.ts'
import { openPage } from '../../../../support/open.ts'
import { innerText } from '../../../../support/page.ts'

test.describe('use-cache-custom-handler-dev', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/use-cache-custom-handler-dev/use-cache-custom-handler-dev.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Reads the rendered cache value over HTTP instead of through the browser. A
  // dev page reload costs seconds on a CI runner, almost all of it downloading
  // and evaluating the dev bundle, which keeps a retried read from fitting in
  // its budget. The value is server-rendered, so a plain request observes the
  // same cache state for a fraction of the cost.
  async function readCachedValue(pathname: string): Promise<string> {
    const response = await fetch(next.url + pathname)
    const value = cheerio.load(await response.text())('#value')

    // Without this the callers, which all assert that the value changed, would
    // accept the empty string that a missing element yields.
    if (value.length === 0) {
      throw new Error(`Found no cached value in the HTML of ${pathname}.`)
    }

    return value.text()
  }

  test('shows the Cold cache badge on a cold load but not on a warm reload through a slow custom handler', async ({
    browser,
  }) => {
    await openPage(browser, next, '/cold-badge')

    // Cold load: the cache misses and fills while streaming, so the cold
    // verdict is reported and (once the dev overlay's socket connects) the
    // badge appears.
    await browser.locator('#value').waitFor()
    await expect(browser.locator('[data-cold-cache-badge]')).toBeVisible({ timeout: 3000 })
    await expect(browser.locator('[data-cold-cache-badge] [data-cache-label]')).toHaveText(
      'Cold cache'
    )

    // Warm reload: the built-in front serves the entry in a microtask, so the
    // read isn't pending at a staged render boundary and no cold verdict is
    // reported - even though the custom handler's own `get` is slow. Without
    // the front, that slow `get` would make this a phantom cold miss. An
    // absence can't be retried on, so wait out the replay window, then assert
    // it never appeared.
    await browser.reload()
    await browser.locator('#value').waitFor()
    await waitFor(500)
    expect(await browser.locator('[data-cold-cache-badge]').isVisible()).toBe(false)
  })

  test('serves a short-expire value warm through a custom handler and re-warms it on each reload', async ({
    browser,
  }) => {
    // Cold load: the custom handler misses, the value generates and is written
    // through to both the backing handler and the dev-only in-memory front. We
    // wait for the streamed-in element without waiting for "load".
    await openPage(browser, next, '/expire-zero', { waitHydration: false, waitUntil: 'commit' })
    await browser.locator('#value').waitFor({ timeout: 5_000 })
    const coldValue = await innerText(browser, '#value')
    expect(Date.parse(coldValue)).not.toBe(NaN)

    // Warm reload: served fast from the front, whose minimum retention keeps
    // the short-`expire` entry. The custom handler's slow `get` isn't on the
    // critical path, and the short `expire` no longer evicts the front entry on
    // every read, so the same cached value shows.
    await livePage().reload({ waitUntil: 'commit' })
    await browser.locator('#value').waitFor({ timeout: 5_000 })
    expect(await innerText(browser, '#value')).toBe(coldValue)

    // Each warm read re-executes the cache function in the background and
    // writes through to the backing, so reads converge to a fresh value. More
    // than one read is needed, because the regeneration that the previous one
    // started has not been written yet.
    await expect.poll(() => readCachedValue('/expire-zero'), { timeout: 3000 }).not.toBe(coldValue)
  })

  test('stops serving a front-cached entry after the backing cache is purged out-of-band', async ({
    browser,
  }) => {
    await openPage(browser, next, '/purged')

    // Cold load: the custom handler misses, the value generates and is written
    // through to both the backing handler and the dev-only in-memory front.
    const coldValue = (await browser.locator('#value').textContent())!

    // Warm reload: served from the front. Its real cache life keeps it
    // shell-eligible, so the same cached value shows immediately.
    await browser.reload()
    expect(await browser.locator('#value').textContent()).toBe(coldValue)

    // Purge the backing handler out-of-band. The front still holds the entry,
    // so it would keep serving the stale value indefinitely if the tiered
    // handler didn't evict it.
    await fetch(next.url + '/purge')

    // The reconcile can only evict the front entry once it has observed the
    // backing miss, so the read that observes it still serves the front copy
    // one last time. Reads converge on a freshly generated value instead of
    // serving the purged copy forever. How many reads that takes is not fixed:
    // the reconcile runs in the background, so a read that lands before it
    // finishes still gets the front copy.
    await expect.poll(() => readCachedValue('/purged'), { timeout: 3000 }).not.toBe(coldValue)
  })
})
