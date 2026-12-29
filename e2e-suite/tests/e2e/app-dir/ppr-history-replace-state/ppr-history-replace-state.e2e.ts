// Ported from test/e2e/app-dir/ppr-history-replace-state/ppr-history-replace-state.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('ppr-history-replace-state', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/ppr-history-replace-state/ppr-history-replace-state.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not remount component', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('input').pressSequentially('a')
    // When the input is remounted, its value is cleared.
    expect(await browser.locator('input').inputValue()).toBe('a')
  })
})
