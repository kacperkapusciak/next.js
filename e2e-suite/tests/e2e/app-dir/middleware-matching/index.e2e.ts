// Ported from test/e2e/app-dir/middleware-matching/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app dir - middleware with custom matcher', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/middleware-matching/index.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should match /:id (without asterisk)', async ({ browser }) => {
    await openPage(browser, next, '/chat/123')
    await expect(browser.locator('p').first()).toHaveText('Home')
  })
})
