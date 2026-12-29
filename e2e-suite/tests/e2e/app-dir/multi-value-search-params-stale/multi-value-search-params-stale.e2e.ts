// Ported from test/e2e/app-dir/multi-value-search-params-stale/multi-value-search-params-stale.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// Regression test for multi-value (repeated key) search param transitions.
//
// Reproductions:
//  - https://github.com/vercel/next.js/issues/94821 (next/form submit)
//  - https://github.com/vercel/next.js/issues/92787 (<Link> navigation)
//  - https://github.com/vercel/next.js/issues/93104 (router.replace)
//
// The client built the page segment cache key with
// `Object.fromEntries(new URLSearchParams(search))`, which only keeps the
// LAST value of a repeated key. So `?foo=bar&foo=baz` and `?foo=baz`
// collapsed to the same key, the multi -> single transition was treated as a
// cache hit, and the page never re-rendered with the new search params.
test.describe('multi-value-search-params-stale', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/multi-value-search-params-stale/multi-value-search-params-stale.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('re-renders when a repeated search param goes from multiple values to one', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    async function expectParams(expected: unknown) {
      await expect
        .poll(
          async () =>
            JSON.parse((await browser.locator('#search-params').textContent()) ?? ''),
          { timeout: 3000 }
        )
        .toEqual(expected)
    }

    await expectParams({})

    await browser.locator('#to-bar').click()
    await expectParams({ foo: 'bar' })

    await browser.locator('#to-bar-baz').click()
    await expectParams({ foo: ['bar', 'baz'] })

    // The buggy transition: multiple values -> a single value.
    await browser.locator('#to-baz').click()
    await expectParams({ foo: 'baz' })
    expect(new URL(await browser.url()).search).toBe('?foo=baz')
  })
})
