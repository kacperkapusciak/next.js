// Ported from test/e2e/app-dir/navigation-layout-suspense/navigation-layout-suspense.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app dir - navigation with Suspense in nested layout', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/navigation-layout-suspense/navigation-layout-suspense.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('resolves data after client navigation to a nested layout with Suspense', async ({
    browser,
  }) => {
    await openPage(browser, next, '/nested')

    await browser.locator('[data-testid="nested-resolved"]').waitFor({ timeout: 10_000 })

    await browser.locator('a[href="/"]').click({ timeout: 10_000 })

    await browser.locator('a[href="/nested"]').click({ timeout: 10_000 })

    await browser.locator('[data-testid="nested-resolved"]').waitFor({ timeout: 10_000 })
  })
})
