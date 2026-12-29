// Ported from test/e2e/app-dir/explicit-parallel-route-children-detection/explicit-parallel-route-children-detection.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('explicit-parallel-route-children-detection', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/explicit-parallel-route-children-detection/explicit-parallel-route-children-detection.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('does not infer children from a layout-only descendant', async ({ browser }) => {
    const response = await fetch(next.url + '/layout-only/anything')
    expect(response.status).toBe(200)

    await openPage(browser, next, '/layout-only/anything')
    await expect(browser.locator('#layout-only-slot')).toHaveText('layout-only slot')
  })

  test('finds route targets nested beneath an ordinary children branch', async ({ browser }) => {
    await openPage(browser, next, '/nested/content/anything')
    await expect(browser.locator('#nested-sidebar')).toHaveText('nested sidebar')
    await expect(browser.locator('#nested-left')).toHaveText('nested left')
    await expect(browser.locator('#nested-right')).toHaveText('nested right')
  })
})
