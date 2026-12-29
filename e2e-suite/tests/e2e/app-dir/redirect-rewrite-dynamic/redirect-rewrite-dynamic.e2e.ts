// Ported from test/e2e/app-dir/redirect-rewrite-dynamic/redirect-rewrite-dynamic.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// Reproduction for https://github.com/vercel/next.js/issues/95195
//
// Proxy rules:
//   /a -> redirect to /
//   /  -> rewrite to /a   (a dynamic, param-reading page)
//
// On a client-side navigation to `/a`, the proxy redirects to `/`. The URL in
// the address bar should update to `/` (the redirect destination), but on the
// 16.3 preview it stays at `/a`. Hard navigation (typing the URL / reload)
// works correctly; only client-side navigation regressed.
test.describe('redirect to a rewritten dynamic route (#95195)', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/redirect-rewrite-dynamic/redirect-rewrite-dynamic.test.ts',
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

  test('hard navigation to /a redirects to /', async ({ browser }) => {
    // Sanity check: the proxy redirect works on a full page load.
    await openPage(browser, next, '/a')
    const page = browser.locator('#page').first()
    await page.waitFor({ timeout: 5_000 })
    await expect(page).toHaveText('slug: a')
    expect(relativeHref(await browser.url())).toBe('/')
  })

  test('client-side navigation to /a should update the URL to /', async ({ browser }) => {
    await openPage(browser, next, '/two')

    // Starting page renders the dynamic `/two` route (slug === "two").
    const page = browser.locator('#page').first()
    await page.waitFor({ timeout: 5_000 })
    await expect(page).toHaveText('slug: two')

    // Reveal the link (prefetch is disabled, so no request fires here) and
    // click it to navigate to /a.
    await browser.locator('input[data-link-accordion="/a"]').click()
    await browser.locator('a[href="/a"]').click()

    // The proxy redirects /a -> / (then rewrites / -> /a). Wait for the client
    // router to settle on the redirect destination: if the redirect isn't
    // reflected (the bug), it times out and fails. The old `page.waitForURL()`
    // waited 60 s.
    await expect
      .poll(async () => new URL(await browser.url()).pathname, { timeout: 60_000 })
      .toBe('/')

    // The rewritten home page content rendered, and the URL reflects the
    // redirect destination `/`, not the link target `/a`.
    await page.waitFor({ timeout: 5_000 })
    await expect(page).toHaveText('slug: a')
    expect(relativeHref(await browser.url())).toBe('/')
  })
})
