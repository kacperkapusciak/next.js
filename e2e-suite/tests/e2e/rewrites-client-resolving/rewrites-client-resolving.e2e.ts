// Ported from test/e2e/rewrites-client-resolving/rewrites-client-resolving.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Client-side rewrites resolving', () => {
  const next = createNextApp({
    source: 'test/e2e/rewrites-client-resolving/rewrites-client-resolving.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should break rewrites chain when dynamic route matches', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#product-link').click()
    await browser.locator('#product').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#product')).toHaveText('product: first')
  })

  test('should break rewrites chain when normal page matches', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#products-link').click()
    await browser.locator('#products').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#products')).toHaveText('products')
  })

  test('should break rewrites chain when dynamic catch-all route matches', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#category-link').click()
    await browser.locator('#category').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#category')).toHaveText('category: first')
  })

  test('should break rewrites chain when dynamic catch-all route multi-level matches', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.locator('#category-link-again').click()
    await browser.locator('#category').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#category')).toHaveText('category: hello/world')
  })

  test('should break rewrites chain after matching /category', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#categories-link').click()
    await browser.locator('#categories').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#categories')).toHaveText('categories')
  })
})
