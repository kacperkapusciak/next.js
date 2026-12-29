// Ported from test/development/app-dir/use-cache-size-zero/use-cache-size-zero.test.ts
// Sandbox: fresh
import { setTimeout as waitFor } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function waitForNoErrorToast(browser: Browser) {
  let didOpenRedbox = false

  try {
    const toast = browser.locator('[data-issues]').first()
    await toast.waitFor({ timeout: 10_000 })
    await toast.click()
    didOpenRedbox = true
  } catch {
    // We expect this to fail.
  }

  if (didOpenRedbox) {
    expect(
      await browser
        .locator('nextjs-portal [aria-labelledby="nextjs__container_errors_label"]')
        .isVisible(),
      'no visible Redbox'
    ).toBe(false)
  }
}

test.describe('use-cache-size-zero', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/use-cache-size-zero/use-cache-size-zero.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('serves the stale cached value on a warm reload, then converges to a fresh one', async ({
    browser,
  }) => {
    // Cold load: the cache misses, so the loading boundary (the only `p` at
    // this point) streams first, and the generated value streams in once the
    // ~1s generation completes. Read while the navigation is still pending,
    // because "load" only fires once the value has streamed in. A locator can
    // only poll once a page is open, hence the blank one.
    await browser.goto('about:blank')
    await Promise.all([
      browser.goto(`${next.url}/reload`),
      expect(browser.locator('p').first()).toHaveText('Loading...', { timeout: 60_000 }),
    ])
    // After observing the streamed fallback, the initial document has finished
    // loading, so the cold request is fully settled before reloading.
    const coldValue = (await browser.locator('#value').textContent())!
    expect(Date.parse(coldValue)).not.toBe(NaN)

    // Warm reload: `cacheMaxMemorySize: 0` still caches in development, so the
    // reload serves the previously cached value fast instead of regenerating
    // it. The entry keeps its default (non-dynamic) cache life, so it's served
    // straight from the cache rather than treated as a dynamic hole. A
    // background revalidation regenerates a fresh entry for the next reload
    // (asserted below).
    // The marker keeps the read from answering from the outgoing document.
    await browser.evaluate(() =>
      document.documentElement.toggleAttribute('data-before-reload', true)
    )
    let warmValue = null as string | null
    await Promise.all([
      browser.reload(),
      expect
        .poll(
          async () => {
            warmValue = await browser.evaluate(() => {
              if (document.documentElement.hasAttribute('data-before-reload')) return null
              const value = document.querySelector<HTMLElement>('#value')
              return value?.checkVisibility() ? value.innerText : null
            })
            return warmValue
          },
          { timeout: 10_000 }
        )
        .not.toBeNull(),
    ])
    expect(warmValue).toBe(coldValue)

    // That warm reload regenerates a fresh entry in the background. Poll with
    // independent requests so we can observe convergence without navigating
    // away from (and potentially cancelling) the warm browser request.
    await expect
      .poll(
        async () => {
          const response = await fetch(`${next.url}/reload`)
          return cheerio
            .load(await response.text())('#value')
            .text()
        },
        { timeout: 3000 }
      )
      .not.toBe(coldValue)

    // Once independent requests observe convergence, confirm the next browser
    // reload also exposes a fresh value through the user-visible path.
    await browser.reload()
    expect(await browser.locator('#value').textContent()).not.toBe(coldValue)
  })

  test('shows the Cold cache badge on an initial cold load and not on a warm reload', async ({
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

    // Warm reload: the dev cache serves the entry without a miss, so no cold
    // verdict is reported. An absence can't be retried on, so wait out the
    // window in which a replayed push would arrive, then assert it never did.
    await browser.reload()
    await browser.locator('#value').waitFor()
    await waitFor(500)
    expect(await browser.locator('[data-cold-cache-badge]').isVisible()).toBe(false)
  })

  test('does not surface a blocking-route error on a warm reload of a fully cached route', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    // Cold load: the page-level `'use cache'` misses and fills in the
    // background while the result streams in immediately.
    await expect(browser.locator('p').first()).toHaveText('Hello, world!', { timeout: 3000 })

    // Warm reload (the second request): the dev cache serves the cached value.
    // The route has no dynamic data, so serving it from cache must not surface
    // a false-positive blocking-route red box.
    await browser.reload()
    await expect(browser.locator('p').first()).toHaveText('Hello, world!', { timeout: 3000 })
    await waitForNoErrorToast(browser)
  })
})
