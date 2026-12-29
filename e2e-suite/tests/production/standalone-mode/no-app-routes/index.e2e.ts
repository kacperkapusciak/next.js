// Ported from test/production/standalone-mode/no-app-routes/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('standalone mode - no app routes', () => {
  const next = createNextApp({
    source: 'test/production/standalone-mode/no-app-routes/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should handle pages rendering correctly', async ({ browser }) => {
    await openPage(browser, next, '/hello')
    await expect(browser.locator('#index')).toHaveText('index-page')
  })
})
