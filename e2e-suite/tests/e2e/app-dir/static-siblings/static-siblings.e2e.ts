// Ported from test/e2e/app-dir/static-siblings/static-siblings.test.ts
/**
 * Static Siblings Tests
 *
 * When a dynamic route like /products/[id] exists alongside a static route
 * like /products/sale at the same URL level, these are called "static
 * siblings." The static route should always take precedence when navigating
 * to its exact URL.
 *
 * Test approach:
 * 1. RSC payload tests (prod only): Verify that information about static
 *    siblings is included in the server response. Skipped in dev because
 *    webpack compiles routes on-demand and only knows about visited routes.
 *    (Turbopack doesn't have this limitation since it builds the full
 *    directory tree from the file system.)
 *    TODO: Replace with end-to-end tests once client behavior is implemented.
 *
 * 2. Navigation tests (dev and prod): Navigate to the dynamic route first,
 *    then go back and click the static sibling link (with prefetch={false}).
 *    Verify the static page renders correctly.
 *
 * The navigation flow ensures the client has seen the dynamic route before
 * attempting to navigate to the sibling. This simulates real-world usage
 * where a user might visit or prefetch a dynamic route, then later navigate
 * to a static sibling URL.
 */
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// `RSC_HEADER` and `NEXT_RSC_UNION_QUERY` in
// packages/next/src/client/components/app-router-headers.ts.
// TODO: These are only needed for the temporary RSC payload tests.
// Remove once client behavior is implemented.
const RSC_HEADER = 'rsc'
const NEXT_RSC_UNION_QUERY = '_rsc'

test.describe('static-siblings', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/static-siblings/static-siblings.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // TODO: This helper is only needed for the temporary RSC payload tests.
  // Remove once client behavior is implemented.
  async function fetchRscResponse(url: string): Promise<string> {
    const response = await fetch(`${next.url}${url}?${NEXT_RSC_UNION_QUERY}`, {
      headers: {
        [RSC_HEADER]: '1',
      },
    })
    return response.text()
  }

  // RSC payload tests are skipped in dev because with webpack, routes are
  // compiled on-demand, so sibling information may not be available until all
  // routes have been visited. (Turbopack doesn't have this limitation.)
  test.describe('cross-route-group siblings', () => {
    // TODO: Replace with end-to-end test once client behavior is implemented
    if (!isNextDev) {
      test('should include static sibling info in the server response', async () => {
        // The static sibling 'sale' is in a different route group than [id]
        const rscPayload = await fetchRscResponse('/products/123')
        expect(rscPayload).toContain('"sale"')
      })
    }

    test('should navigate to static sibling after visiting dynamic route', async ({ browser }) => {
      await openPage(browser, next, '/')

      // Step 1: Navigate to the dynamic route first to "discover" it
      await browser.locator('input[data-link-accordion="/products/123"]').click()
      await browser.locator('a[href="/products/123"]').click()

      // Verify we're on the dynamic route
      await expect(browser.locator('#product-page')).toHaveText('Product page (dynamic route)')

      // Step 2: Navigate back to the home page
      await browser.back()
      await browser.locator('#home-page').waitFor()

      // Step 3: Navigate to the static sibling with prefetch={false}
      await browser.locator('#link-to-sale').click()

      // Verify the static sibling page rendered
      await expect(browser.locator('#sale-page')).toHaveText('Sale page (static sibling)')
    })
  })

  test.describe('same-directory siblings', () => {
    // TODO: Replace with end-to-end test once client behavior is implemented
    if (!isNextDev) {
      test('should include static sibling info in the server response', async () => {
        // The static sibling 'featured' is in the same directory as [id]
        const rscPayload = await fetchRscResponse('/items/123')
        expect(rscPayload).toContain('"featured"')
      })
    }

    test('should navigate to static sibling after visiting dynamic route', async ({ browser }) => {
      await openPage(browser, next, '/')

      // Step 1: Navigate to the dynamic route first to "discover" it
      await browser.locator('input[data-link-accordion="/items/456"]').click()
      await browser.locator('a[href="/items/456"]').click()

      // Verify we're on the dynamic route
      await expect(browser.locator('#item-page')).toHaveText('Item page (dynamic route)')

      // Step 2: Navigate back to the home page
      await browser.back()
      await browser.locator('#home-page').waitFor()

      // Step 3: Navigate to the static sibling with prefetch={false}
      await browser.locator('#link-to-featured').click()

      // Verify the static sibling page rendered
      await expect(browser.locator('#featured-page')).toHaveText('Featured items (static sibling)')
    })
  })

  test.describe('parallel route siblings', () => {
    // TODO: Replace with end-to-end test once client behavior is implemented
    if (!isNextDev) {
      test('should include static sibling info in the server response', async () => {
        // The static sibling 'settings' is in a parallel route slot
        const rscPayload = await fetchRscResponse('/dashboard/123')
        expect(rscPayload).toContain('"settings"')
      })
    }

    test('should navigate to static sibling after visiting dynamic route', async ({ browser }) => {
      await openPage(browser, next, '/')

      // Step 1: Navigate to the dynamic route first to "discover" it
      await browser.locator('input[data-link-accordion="/dashboard/789"]').click()
      await browser.locator('a[href="/dashboard/789"]').click()

      // Verify we're on the dynamic route
      await expect(browser.locator('#panel-item-page')).toHaveText(
        'Panel item (dynamic in parallel route)'
      )

      // Step 2: Navigate back to the home page
      await browser.back()
      await browser.locator('#home-page').waitFor()

      // Step 3: Navigate to the static sibling with prefetch={false}
      await browser.locator('#link-to-settings').click()

      // Verify the static sibling page rendered
      await expect(browser.locator('#panel-settings-page')).toHaveText(
        'Panel settings (static sibling in parallel route)'
      )
    })
  })

  test.describe('deeply nested siblings', () => {
    // TODO: Replace with end-to-end test once client behavior is implemented
    if (!isNextDev) {
      test('should include static sibling info in the server response', async () => {
        // The static sibling 'electronics' is deeply nested with multiple layouts
        const rscPayload = await fetchRscResponse('/categories/phones')
        expect(rscPayload).toContain('"electronics"')
        // Nested segments inside 'electronics' should NOT be leaked as siblings
        expect(rscPayload).not.toContain('"computers"')
        expect(rscPayload).not.toContain('"laptops"')
      })
    }

    test('should navigate to static sibling after visiting dynamic route', async ({ browser }) => {
      await openPage(browser, next, '/')

      // Step 1: Navigate to the dynamic route first to "discover" it
      await browser.locator('input[data-link-accordion="/categories/phones"]').click()
      await browser.locator('a[href="/categories/phones"]').click()

      // Verify we're on the dynamic route
      await expect(browser.locator('#category-page')).toContainText('Dynamic category page')

      // Step 2: Navigate back to the home page
      await browser.back()
      await browser.locator('#home-page').waitFor()

      // Step 3: Navigate to the deeply nested static sibling with prefetch={false}
      await browser.locator('#link-to-laptops').click()

      // Verify the static sibling page rendered with all its layouts
      await expect(browser.locator('#laptops-page')).toContainText('Laptops')

      // Verify the nested layouts are present
      await expect(browser.locator('[data-electronics-layout]')).toBeVisible()
      await expect(browser.locator('[data-computers-layout]')).toBeVisible()
      await expect(browser.locator('[data-laptops-layout]')).toBeVisible()
    })
  })
})
