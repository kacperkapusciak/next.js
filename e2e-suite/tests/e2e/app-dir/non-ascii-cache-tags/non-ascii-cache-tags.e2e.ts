// Ported from test/e2e/app-dir/non-ascii-cache-tags/non-ascii-cache-tags.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

// Regression test for https://github.com/vercel/next.js/issues/93142
//
// Any non-ASCII character (Hebrew, Arabic, CJK, emoji, …) in a cache tag —
// whether it's a path-derived implicit tag or a user-supplied tag from
// `cacheTag()`, `unstable_cache({tags})`, or `fetch({next:{tags}})` — gets
// written into the internal `x-next-cache-tags` HTTP header on ISR responses.
// Node's `validateHeaderValue` rejects any byte outside `\t\x20-\x7e`, so the
// response crashes with `ERR_INVALID_CHAR`.
//
// On Vercel deploy stale-if-error masks the 500 from clients, but revalidation
// itself keeps failing and the cache stops refreshing for affected routes. The
// revalidate / updateTag cases here cover that round-trip: a cached entry keyed
// under a non-ASCII path / tag must actually be invalidated by
// `revalidatePath`, `revalidateTag`, or `updateTag` against each cache backend.
test.describe('non-ASCII cache tags', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/non-ascii-cache-tags/non-ascii-cache-tags.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const SLUG = '🎉'
  const TAG = '🎂'
  const FETCH_TAG = '🌮'
  const UNSTABLE_TAG = '🌶'
  const PATH = `/${encodeURIComponent(SLUG)}`

  const renderText = async (selector: string) =>
    cheerio
      .load(await (await fetch(next.url + PATH)).text())(selector)
      .text()

  test('serves a non-ASCII slug ISR page without ERR_INVALID_CHAR', async () => {
    const res = await fetch(next.url + PATH)
    expect(res.status).toBe(200)

    if (isNextDeploy) {
      const tags = res.headers.get('x-next-cache-tags')
      if (tags !== null) {
        // Anything outside the validation character class would have
        // crashed `setHeader` on the way out, so reaching the client at
        // all is itself a signal — but assert explicitly to guard format.
        expect(tags).toMatch(/^[\t\x20-\x7e]+$/)
      }
    }
  })

  test('invalidates a cached entry via revalidatePath with a non-ASCII path', async () => {
    const initial = await renderText('#cached-time')

    const res = await fetch(`${next.url}/api/revalidate?path=${encodeURIComponent(`/${SLUG}`)}`, {
      method: 'POST',
    })
    expect(res.status).toBe(200)

    // Revalidation may take a moment to propagate.
    await expect.poll(() => renderText('#cached-time'), { timeout: 3_000 }).not.toBe(initial)
  })

  test('invalidates a cached entry via revalidateTag with a non-ASCII tag', async () => {
    const initial = await renderText('#cached-time')

    const res = await fetch(`${next.url}/api/revalidate?tag=${encodeURIComponent(TAG)}`, {
      method: 'POST',
    })
    expect(res.status).toBe(200)

    await expect.poll(() => renderText('#cached-time'), { timeout: 3_000 }).not.toBe(initial)
  })

  test('invalidates a fetch entry tagged with a non-ASCII tag via revalidateTag', async () => {
    const initial = await renderText('#fetched')

    const res = await fetch(`${next.url}/api/revalidate?tag=${encodeURIComponent(FETCH_TAG)}`, {
      method: 'POST',
    })
    expect(res.status).toBe(200)

    await expect.poll(() => renderText('#fetched'), { timeout: 3_000 }).not.toBe(initial)
  })

  test('invalidates an `unstable_cache` entry tagged with a non-ASCII tag via revalidateTag', async () => {
    const initial = await renderText('#unstable-cached-time')

    const res = await fetch(`${next.url}/api/revalidate?tag=${encodeURIComponent(UNSTABLE_TAG)}`, {
      method: 'POST',
    })
    expect(res.status).toBe(200)

    await expect
      .poll(() => renderText('#unstable-cached-time'), { timeout: 3_000 })
      .not.toBe(initial)
  })

  test('invalidates a cached entry via updateTag with a non-ASCII tag (Server Action)', async ({
    browser,
  }) => {
    await openPage(browser, next, PATH)
    const initial = await browser.locator('#cached-time').textContent()

    await browser.locator('#update-tag').click()

    await expect
      .poll(() => browser.locator('#cached-time').textContent(), { timeout: 3_000 })
      .not.toBe(initial)
  })
})
