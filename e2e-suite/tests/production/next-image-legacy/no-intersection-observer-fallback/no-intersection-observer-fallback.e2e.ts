// Ported from test/production/next-image-legacy/no-intersection-observer-fallback/no-intersection-observer-fallback.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const src = 'https://example.com/myaccount/foox.jpg?auto=format&fit=max&w=2000'
const srcset =
  'https://example.com/myaccount/foox.jpg?auto=format&fit=max&w=1024 1x, https://example.com/myaccount/foox.jpg?auto=format&fit=max&w=2000 2x'

test.describe('Image Component No IntersectionObserver test', () => {
  const next = createNextApp({
    source:
      'test/production/next-image-legacy/no-intersection-observer-fallback/no-intersection-observer-fallback.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('SSR Lazy Loading Tests', () => {
    test('should automatically load images if observer does not exist', async ({ browser }) => {
      await openPage(browser, next, '/no-observer')

      await expect
        .poll(() => browser.evaluate('IntersectionObserver'), { timeout: 3000 })
        .toBeNull()

      await expect(browser.locator('#lazy-no-observer')).toHaveAttribute('src', src)
      await expect(browser.locator('#lazy-no-observer')).toHaveAttribute('srcset', srcset)
    })
  })

  test.describe('Client-side Lazy Loading Tests', () => {
    test('should automatically load images if observer does not exist', async ({ browser }) => {
      await openPage(browser, next, '/')

      await expect
        .poll(() => browser.evaluate('IntersectionObserver'), { timeout: 3000 })
        .toBeNull()

      await browser.locator('#link-no-observer').click()

      await expect(browser.locator('#lazy-no-observer')).toHaveAttribute('src', src, {
        timeout: 3000,
      })
      await expect(browser.locator('#lazy-no-observer')).toHaveAttribute('srcset', srcset, {
        timeout: 3000,
      })
    })
  })
})
