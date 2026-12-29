// Ported from test/e2e/app-dir/crypto-globally-available/crypto-globally-available.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Web Crypto API is available globally', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/crypto-globally-available/crypto-globally-available.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Recommended for tests that need a full browser
  test('should be available in Server Components', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('p').first()).toHaveText('crypto is available')
  })

  // In case you need to test the response object
  test('should be available in Route Handlers', async () => {
    const res = await fetch(next.url + '/handler')
    const html = await res.text()
    expect(html).toContain('crypto is available')
  })
})
