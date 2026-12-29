// Ported from test/e2e/app-dir/catchall-specificity/catchall-specificity.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('catchall-specificity', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/catchall-specificity/catchall-specificity.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should match the generic catchall correctly', async ({ browser }) => {
    await openPage(browser, next, '/foo')

    await expect(browser.locator('body')).toContainText('Generic Page')
  })

  test('should match the specific catchall correctly', async ({ browser }) => {
    await openPage(browser, next, '/specific')

    await expect(browser.locator('body')).toContainText('Specific Page')
  })
})
