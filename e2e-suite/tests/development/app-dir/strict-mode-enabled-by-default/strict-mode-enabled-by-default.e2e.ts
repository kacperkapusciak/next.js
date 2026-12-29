// Ported from test/development/app-dir/strict-mode-enabled-by-default/strict-mode-enabled-by-default.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Strict Mode enabled by default', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/strict-mode-enabled-by-default/strict-mode-enabled-by-default.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should work using browser', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('p')).toHaveText('2', { timeout: 3000 })
  })
})
