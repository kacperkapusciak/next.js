// Ported from test/e2e/app-dir/bfcache-regression/bfcache-regression.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { assertNoConsoleErrors } from '../console-errors.util.ts'

test.describe('bfcache-regression', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/bfcache-regression/bfcache-regression.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Development documents are served with `no-store`, so a back navigation
  // re-fetches the page instead of restoring it from the browser's HTTP cache.
  // A restored document would re-execute the page scripts while React's debug
  // channel has no data for its request id, which blocks hydration and leaves
  // the page without interactivity.
  test('should preserve interactivity after navigating back from another page via MPA navigation', async ({
    browser,
  }) => {
    // In webpack dev, compiling a new route on demand while another page is
    // open triggers an HMR cycle that has no Fast Refresh boundary, surfacing
    // a "performing full reload" warning on the open page. Warm up the target
    // page in parallel with the browser load so it's already compiled by the
    // time we click the link.
    await Promise.all([
      openPage(browser, next, '/', { pushErrorAsConsoleLog: true }),
      !next.isTurbopack
        ? fetch(next.url + '/target-page')
            .then((response) => response.text())
            .catch(() => {})
        : null,
    ])

    // Verify initial state and that the counter is interactive.
    await browser.locator('#increment').click({ timeout: 5_000 })

    await expect(browser.locator('#count')).toHaveText('Count: 1', { timeout: 3_000 })

    // Navigate away to another page by clicking the link (full page
    // navigation, not a client-side navigation).
    await browser.locator('a[href="/target-page"]').click({ timeout: 5_000 })

    await expect(browser.locator('h2').first()).toHaveText('Target Page')

    // Navigate back (simulates clicking the browser back button).
    await browser.back()

    // After navigating back, the page should be interactive.
    await expect(browser.locator('#count')).toHaveText('Count: 0', { timeout: 3_000 })

    await browser.locator('#increment').click({ timeout: 5_000 })

    await expect(browser.locator('#count')).toHaveText('Count: 1', { timeout: 3_000 })

    await assertNoConsoleErrors(browser)
  })
})
