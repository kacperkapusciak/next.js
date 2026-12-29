// Ported from test/e2e/app-dir/parallel-routes-root-slot/parallel-routes-root-slot.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('parallel-routes-root-slot', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/parallel-routes-root-slot/parallel-routes-root-slot.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('Should render the root parallel route', async ({ browser }) => {
    await openPage(browser, next, '/')
    // both the page slot (children) and the parallel slot should be rendered at the root layout
    await expect(browser.locator('body')).toContainText('@children rendered')
    await expect(browser.locator('body')).toContainText('@slot rendered')
  })
})
