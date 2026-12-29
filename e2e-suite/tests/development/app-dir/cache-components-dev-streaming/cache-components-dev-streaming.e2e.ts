// Ported from test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming.test.ts
// Sandbox: fresh
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectCollapsedRedbox } from '../../../../support/overlay.ts'

/** `toBeDateString()` on the text of a visible element. */
async function expectDateString(browser: Browser, selector: string, timeout = 5_000) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout })
  expect(Date.parse((await element.textContent()) ?? '')).not.toBe(NaN)
}

/**
 * The text of whichever element the shell shows first. It holds on to that
 * element, so a fallback that is replaced right away is still the one read.
 */
async function firstShownText(selector: string) {
  const element = await livePage().waitForSelector(selector, { timeout: 5_000 })
  return element.innerText()
}

test.describe('cache-components-dev-streaming', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should stream suspense boundaries while filling caches in the background', async ({
    browser,
  }) => {
    await openPage(browser, next, '/use-cache', {
      waitHydration: false,
      // do not wait for "load", we want to inspect the page as it streams in
      waitUntil: 'commit',
    })

    // The loading boundary should be streamed immediately, without waiting for
    // the cache to be filled. The selector matches the fallback and the content
    // alike, so it resolves with whichever one the shell delivers, and only the
    // fallback is an acceptable answer here. Read it at commit so we don't wait
    // for "load" (which only fires once the cache has filled).
    expect(await firstShownText('#cached, #cached-fallback')).toBe('Loading...')

    // Eventually, the cache content should be streamed in. The boundary reveals
    // `#cached` atomically with its final content, so waiting for the element
    // is enough. The wait must cover more than the 2s fill. The content bytes
    // arrive while the browser still evaluates the dev bundle, so on a loaded
    // machine the reveal lands seconds after the response completed. The
    // explicit 10s is the `waitForElementByCss` default that `elementByCss`
    // narrows to 5s.
    await expectDateString(browser, '#cached', 10_000)

    // Now that the cache is filled, it should be served immediately with the
    // shell on the next page load, without going through the loading boundary.
    // The combined selector resolves with whichever one the shell delivers, so
    // a fallback appearing first would fail this assertion.
    await livePage().reload({ waitUntil: 'commit' })
    expect(Date.parse(await firstShownText('#cached, #cached-fallback'))).not.toBe(NaN)
  })

  test('streams a Suspense fallback above a private cache while filling it in the background', async ({
    browser,
  }) => {
    await openPage(browser, next, '/use-cache-private', {
      waitHydration: false,
      // do not wait for "load", we want to inspect the page as it streams in
      waitUntil: 'commit',
    })

    // The loading boundary should be streamed immediately, without waiting for
    // the private cache to be filled. Read it at commit so
    // we don't wait for "load" (which only fires once the cache has filled).
    expect(await firstShownText('#private-fallback')).toBe('Loading...')

    // Eventually, the private cache content streams in. Waiting for the element
    // (without waiting for "load") is enough; the boundary reveals `#private`
    // atomically with its final content, so no retry is needed.
    await expectDateString(browser, '#private')
  })

  test('streams dynamic content immediately while a sibling cache is still filling', async ({
    browser,
  }) => {
    await openPage(browser, next, '/dynamic-streaming', {
      waitHydration: false,
      // do not wait for "load", we want to inspect the page as it streams in
      waitUntil: 'commit',
    })

    // The dynamic content (guarded by `await connection()`) must stream right
    // away, in parallel with the sibling's long-running cache fill, rather than
    // being withheld until the cache finishes filling.
    //
    // Read without waiting for the page "load" event,
    // which (with `waitUntil: 'commit'`) only fires once the slow cache has
    // filled, advancing past the very window this test inspects.
    expect(await firstShownText('#dynamic')).toBe('dynamic content')

    // The slow cache is still filling at this point, so its fallback is shown
    // and its content hasn't streamed in yet.
    expect(await browser.locator('#cached-fallback').isVisible()).toBe(true)
    expect(await browser.locator('#cached').isVisible()).toBe(false)

    // Eventually the cache fills and its content streams in. The fill takes
    // ~5s, so allow a longer wait than the default 5s selector timeout.
    await expectDateString(browser, '#cached', 10_000)
  })

  // The following are smoke tests that Cache Components validation still
  // surfaces errors for both cold-cache renders (validated via a separate
  // warm-cache render) and warm-cache renders (validated via the streamed
  // render's own chunks). The full variety of validation errors is covered by
  // the cache-components-errors test suite.

  test('shows a validation redbox for uncached IO on cold and warm caches', async ({ browser }) => {
    await openPage(browser, next, '/uncached-io')

    // Cold cache miss: validation runs against a separate warm-cache render.
    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Next.js encountered uncached data during prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/uncached-io/page.tsx (11:19) @ UncachedIO
     > 11 |   await setTimeout(100)
          |                   ^",
       "stack": [
         "UncachedIO app/uncached-io/page.tsx (11:19)",
         "Page app/uncached-io/page.tsx (21:7)",
       ],
     }
    `
    )

    // The cache filled while streaming; capture the value to confirm the
    // refresh is a hit.
    await expectDateString(browser, '#cached')
    const cachedDate = (await browser.locator('#cached').first().textContent())!

    await browser.reload()

    // Warm cache hit: validation runs against the streamed render's own chunks,
    // and the cached value is re-served rather than recomputed.
    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Next.js encountered uncached data during prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/uncached-io/page.tsx (11:19) @ UncachedIO
     > 11 |   await setTimeout(100)
          |                   ^",
       "stack": [
         "UncachedIO app/uncached-io/page.tsx (11:19)",
         "Page app/uncached-io/page.tsx (21:7)",
       ],
     }
    `
    )
    await expect(browser.locator('#cached').first()).toHaveText(cachedDate)
  })

  test('shows a validation redbox for sync IO on cold and warm caches', async ({ browser }) => {
    await openPage(browser, next, '/sync-io')

    // Cold cache miss: validation runs against a separate warm-cache render.
    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Next.js encountered the unstable value Date() while prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/sync-io/page.tsx (11:24) @ SyncIO
     > 11 |   return <p id="sync">{Date()}</p>
          |                        ^",
       "stack": [
         "SyncIO app/sync-io/page.tsx (11:24)",
         "Page app/sync-io/page.tsx (20:7)",
       ],
     }
    `
    )

    // The cache filled while streaming; capture the value to confirm the
    // refresh is a hit.
    await expectDateString(browser, '#cached')
    const cachedDate = (await browser.locator('#cached').first().textContent())!

    await browser.reload()

    // Warm cache hit: validation runs against the streamed render's own chunks,
    // and the cached value is re-served rather than recomputed.
    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Next.js encountered the unstable value Date() while prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/sync-io/page.tsx (11:24) @ SyncIO
     > 11 |   return <p id="sync">{Date()}</p>
          |                        ^",
       "stack": [
         "SyncIO app/sync-io/page.tsx (11:24)",
         "Page app/sync-io/page.tsx (20:7)",
       ],
     }
    `
    )
    await expect(browser.locator('#cached').first()).toHaveText(cachedDate)
  })
})
