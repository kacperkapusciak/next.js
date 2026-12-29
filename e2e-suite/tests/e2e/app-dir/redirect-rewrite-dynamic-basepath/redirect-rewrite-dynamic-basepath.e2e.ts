// Ported from test/e2e/app-dir/redirect-rewrite-dynamic-basepath/redirect-rewrite-dynamic-basepath.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// Reproduction for https://github.com/amannn/nextjs-16-3-bug-repro-basepath
// (the basePath variant of ../redirect-rewrite-dynamic, see issue #95195).
//
// `basePath: '/base/path'` is configured, and the proxy rules are:
//   /a -> redirect to /
//   /  -> rewrite to /a   (a dynamic, param-reading page)
//
// On a client-side navigation to `/base/path/a`, the proxy redirects to
// `/base/path`. The URL in the address bar should update to `/base/path`,
// but on the 16.3 preview it became `/`: the cache-busting redirect issued
// by `validateRSCRequestHeaders` was built from the basePath-stripped
// `req.url`, so the client committed a URL outside the basePath (a reload
// from there 404s). Hard navigation works correctly; only client-side
// navigation regressed.
test.describe('redirect to a rewritten dynamic route with basePath', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/redirect-rewrite-dynamic-basepath/redirect-rewrite-dynamic-basepath.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('disabled in development', () => {})
    return
  }

  function relativeHref(href: string) {
    const url = new URL(href)
    return url.pathname + url.search + url.hash
  }

  test('hard navigation to /a redirects to the basePath root', async ({ browser }) => {
    // Sanity check: the proxy redirect works on a full page load.
    await openPage(browser, next, '/base/path/a')
    const page = browser.locator('#page').first()
    await page.waitFor({ timeout: 5_000 })
    await expect(page).toHaveText('slug: a')
    expect(relativeHref(await browser.url())).toBe('/base/path')
  })

  test('client-side navigation to /a should keep the basePath in the URL', async ({ browser }) => {
    await openPage(browser, next, '/base/path/two')

    // Starting page renders the dynamic `/two` route (slug === "two").
    const page = browser.locator('#page').first()
    await page.waitFor({ timeout: 5_000 })
    await expect(page).toHaveText('slug: two')

    // Reveal the link (prefetch is disabled, so no request fires here) and
    // click it to navigate to /a. The rendered anchor includes the basePath.
    await browser.locator('input[data-link-accordion="/a"]').click()
    await browser.locator('a[href="/base/path/a"]').click()

    // The proxy redirects /a -> / (then rewrites / -> /a). Wait for the client
    // router to settle on the redirect destination: if the basePath is dropped
    // (the bug), it times out and fails. The old `page.waitForURL()` waited 60 s.
    await expect
      .poll(async () => new URL(await browser.url()).pathname, { timeout: 60_000 })
      .toBe('/base/path')

    // The rewritten home page content rendered, and the URL reflects the
    // redirect destination `/base/path`, not `/` and not the link target.
    await page.waitFor({ timeout: 5_000 })
    await expect(page).toHaveText('slug: a')
    expect(relativeHref(await browser.url())).toBe('/base/path')
  })
})
