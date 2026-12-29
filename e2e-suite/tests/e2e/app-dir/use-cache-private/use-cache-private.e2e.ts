// Ported from test/e2e/app-dir/use-cache-private/use-cache-private.test.ts
// Sandbox: fresh
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const pprEnabled = process.env.__NEXT_CACHE_COMPONENTS === 'true'

async function readValue(browser: Browser) {
  const value = browser.locator('#value')
  await value.waitFor({ timeout: 10_000 })
  return value.textContent()
}

test.describe('use-cache-private', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/use-cache-private/use-cache-private.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('excludes private caches from prerenders', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(browser.locator('#page-sentinel')).toHaveText(
      next.isNextDev || !pprEnabled ? 'runtime' : 'buildtime'
    )

    await expect(browser.locator('#private-sentinel')).toHaveText('runtime')
  })

  test('allows reading cookies in private caches', async ({ browser }) => {
    await openPage(browser, next, '/cookies')

    await expect(browser.locator('#test-cookie')).toHaveText('<empty>')

    await browser.setCookies([{ url: next.url, name: 'test-cookie', value: 'foo' }])
    await browser.reload()

    await expect(browser.locator('#test-cookie')).toHaveText('foo')
  })

  test('allows reading search params in private caches', async ({ browser }) => {
    await openPage(browser, next, '/search-params?q=foo')

    await expect(browser.locator('#search-param')).toHaveText('foo')

    await browser.goto(new URL('/search-params?q=bar', next.url).href)

    await expect(browser.locator('#search-param')).toHaveText('bar')
  })

  test('serves a stale entry on reload in dev and warms a fresh one in the background', async ({
    browser,
  }) => {
    await openPage(browser, next, '/stale-while-revalidate')
    const initialValue = await readValue(browser)

    await browser.reload()
    const reloadedValue = await readValue(browser)

    if (next.isNextDev) {
      // In dev the private entry is persisted and forced to `revalidate: 0`, so
      // it is always stale and served immediately on reload while a fresh entry
      // warms in the background.
      expect(reloadedValue).toBe(initialValue)

      // A subsequent reload reflects the freshly warmed value.
      await expect(async () => {
        await browser.reload()
        const warmedValue = await readValue(browser)
        expect(warmedValue).not.toBe(initialValue)
      }).toPass({ timeout: 3_000 })
    } else {
      // In production private entries are not persisted, so every load re-runs
      // the cache and shows a fresh value.
      expect(reloadedValue).not.toBe(initialValue)
    }
  })

  test('keys persisted entries by cookies in dev', async ({ browser }) => {
    await openPage(browser, next, '/stale-while-revalidate')

    const readValueWithCookie = async (value: string) => {
      await browser.setCookies([{ url: next.url, name: 'use-cache-private-test', value }])
      await browser.reload()
      return readValue(browser)
    }

    const valueA = await readValueWithCookie('a')
    const valueB = await readValueWithCookie('b')

    // A different cookie produces a different private entry.
    expect(valueB).not.toBe(valueA)

    const valueA2 = await readValueWithCookie('a')

    if (next.isNextDev) {
      // Switching back to the original cookie hits its own persisted entry,
      // which proves the entry is keyed by the cookie (and not shared with the
      // other cookie's entry).
      expect(valueA2).toBe(valueA)
    } else {
      // Private entries are not persisted in production.
      expect(valueA2).not.toBe(valueA)
    }
  })

  test('keys persisted entries by headers in dev', async () => {
    const renderValue = async (headerValue: string) => {
      const response = await fetch(next.url + '/stale-while-revalidate', {
        headers: { 'x-use-cache-private-test': headerValue },
      })
      return cheerio
        .load(await response.text())('#value')
        .text()
    }

    const valueA = await renderValue('a')
    const valueB = await renderValue('b')

    // A different header value produces a different private entry.
    expect(valueB).not.toBe(valueA)

    const valueA2 = await renderValue('a')

    if (next.isNextDev) {
      // Re-sending the original header value hits its own persisted entry, which
      // proves the entry is keyed by request headers (and not shared with the
      // other header value's entry).
      expect(valueA2).toBe(valueA)
    } else {
      // Private entries are not persisted in production.
      expect(valueA2).not.toBe(valueA)
    }
  })

  test('dedupes private caches within a route handler request', async () => {
    const response = await fetch(next.url + '/route-handler?id=dedupe', {
      headers: { cookie: 'use-cache-private-test=from-cookie' },
    })

    const { concurrentA, concurrentB, sequential } = await response.json()

    // The cache function read the request's cookie.
    expect(concurrentA).toMatch(/^dedupe:from-cookie:/)

    // Two concurrent calls join a single in-flight invocation.
    expect(concurrentB).toBe(concurrentA)

    // A call made after the in-flight window has closed is served the entry
    // that the request retained.
    expect(sequential).toBe(concurrentA)
  })

  test('does not share a route handler private cache entry across requests', async () => {
    const fetchValue = async () => {
      const response = await fetch(next.url + '/route-handler?id=cross-request')
      const { concurrentA } = await response.json()

      return concurrentA
    }

    const initialValue = await fetchValue()

    if (next.isNextDev) {
      // In dev the private entry is persisted and forced to `revalidate: 0`, so
      // it is always stale and served immediately on the next request while a
      // fresh entry warms in the background.
      expect(await fetchValue()).toBe(initialValue)

      // A subsequent request reflects the freshly warmed value.
      await expect.poll(fetchValue, { timeout: 3_000 }).not.toBe(initialValue)
    } else {
      // In production private entries are neither persisted nor deduped across
      // requests, so every request re-runs the cache function.
      expect(await fetchValue()).not.toBe(initialValue)
    }
  })

  test('revalidates a persisted entry by tag in dev', async ({ browser }) => {
    if (!next.isNextDev) {
      // Private caches are only persisted in development, so tag revalidation
      // of a persisted private entry is a dev-only concern.
      return
    }

    await openPage(browser, next, '/update-tag')
    expect(await readValue(browser)).toBe('initial')

    // The server action sets the value to 'updated' and revalidates the tag,
    // then triggers a refresh. That refresh's private read must already reflect
    // the new value: `updateTag` invalidated the persisted entry, so it is
    // regenerated rather than served stale (which would still show 'initial' on
    // this first read, only converging on a later one).
    await browser.locator('#update').click()

    await expect(browser.locator('#value')).toHaveText('updated', { timeout: 3_000 })
  })
})
