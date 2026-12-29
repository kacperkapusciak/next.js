// Ported from test/e2e/app-dir/pages-to-app-routing/cross-router-shadowing.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// Regression test for https://github.com/vercel/next.js/issues/74696.
//
// Route structure:
//
// ```
//   app/[locale]/about/page.tsx         -> App Router
//   pages/[locale]/some-page/index.tsx  -> Pages Router (start page)
//   pages/[locale]/[category]/index.tsx -> Pages Router (matches /en/about)
// ```
//
// `/en/about` is served by the App Router page `app/[locale]/about` even though
// the Pages Router dynamic route `pages/[locale]/[category]` also matches it:
// the more specific static `about` segment wins, the same way `/en/some-page`
// is served by `some-page` rather than `[category]`. A hard reload of
// `/en/about` renders the App Router page. A client-side navigation to it from
// a Pages Router page must reach that same App Router page, not the Pages
// Router `[category]` route.
//
// All three pages expose a `#page-title` element with distinct text, so the
// rendered route is asserted directly on that text.
test.describe('pages-to-app-routing with cross-router shadowing', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/pages-to-app-routing/cross-router-shadowing.test.ts',
    setup: { files: fileRef('fixtures/cross-router-shadowing') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should client-navigate to the app route, not the shadowing pages dynamic route', async ({
    browser,
  }) => {
    // In dev the first request to a not-yet-registered dynamic route can return a
    // transient 404 (a cold-start race, observed flaking in CI). Warm the route up
    // with a direct request before driving the browser so the navigation is
    // deterministic.
    await expect
      .poll(async () => (await fetch(next.url + '/en/some-page')).status, { timeout: 3_000 })
      .toBe(200)

    await openPage(browser, next, '/en/some-page')
    await expect(browser.locator('#page-title')).toHaveText('Pages Some Page: en')

    await browser.locator('#to-locale-about-link').click({ timeout: 5_000 })

    // Wait until the navigation has committed (the URL reflects the target and
    // the title is no longer the start page). In dev the conflicting route is
    // compiled on demand, so this can take a few seconds.
    await expect(async () => {
      expect(await browser.url()).toContain('/en/about')
      expect(await browser.locator('#page-title').textContent()).not.toBe('Pages Some Page: en')
    }).toPass({ timeout: 15_000 })

    await expect(browser.locator('#page-title')).toHaveText('App About: en')
  })

  test('should render the app route on a hard reload of the same URL', async ({ browser }) => {
    await openPage(browser, next, '/en/about')

    await expect(browser.locator('#page-title')).toHaveText('App About: en')
  })

  test('should still client-navigate to a real pages dynamic route (no spurious hard navigation)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/en/some-page')
    await expect(browser.locator('#page-title')).toHaveText('Pages Some Page: en')

    await browser.locator('#to-category-link').click({ timeout: 5_000 })

    await expect(async () => {
      expect(await browser.url()).toContain('/en/products')
      expect(await browser.locator('#page-title').textContent()).not.toBe('Pages Some Page: en')
    }).toPass({ timeout: 15_000 })

    // `/en/products` is owned by the Pages Router `[category]` route, not an
    // app route, so this navigation must stay a client-side navigation within
    // the Pages Router rather than hard-navigate.
    await expect(browser.locator('#page-title')).toHaveText('Pages Category: products (en)')
  })
})
