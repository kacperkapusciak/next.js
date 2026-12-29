// Ported from test/e2e/app-dir/segment-cache/stale-search-params-on-replace-regression/stale-search-params-on-replace-regression.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('segment cache - stale search params on replace regression', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/segment-cache/stale-search-params-on-replace-regression/stale-search-params-on-replace-regression.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('skipped in dev mode', () => {})
    return
  }

  // Regression test for https://github.com/vercel/next.js/issues/91658.
  //
  // Reproduction is taken directly from the user's report and from their
  // minimal repro at https://github.com/dlehmhus/next-router-replace-bug:
  //
  // 1. Build and start the application.
  // 2. Open `/?query=param` directly in the browser (full page load).
  // 3. Click `<Link href="/dummy-page-1">` — navigates to /dummy-page-1.
  // 4. Click `<Link href="/dummy-page-2">` — navigates to /dummy-page-2.
  // 5. Click the button that calls `router.replace('/')`.
  //
  // Expected: URL is `/` with no search string.
  // Buggy:   URL becomes `/?query=param` — the search string from the
  //          original page load is restored.

  test('router.replace to a clean URL clears the search params from the initial page load', async ({
    browser,
  }) => {
    await openPage(browser, next, '/?query=param')
    await browser.locator('#home').waitFor({ timeout: 10_000 })

    await browser.locator('#link-to-dummy-1').click()
    await browser.locator('#dummy-page-1').waitFor({ timeout: 10_000 })

    await browser.locator('#link-to-dummy-2').click()
    await browser.locator('#dummy-page-2').waitFor({ timeout: 10_000 })

    await browser.locator('#go-home').click()
    await browser.locator('#home').waitFor({ timeout: 10_000 })

    await expect
      .poll(
        async () => {
          const { pathname, search } = new URL(await browser.url())
          return { pathname, search }
        },
        { timeout: 3_000 }
      )
      .toEqual({ pathname: '/', search: '' })
  })
})
