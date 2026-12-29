// Ported from test/e2e/app-dir/duplicate-layout-components/duplicate-layout-components.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app dir - duplicate layout components', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/duplicate-layout-components/duplicate-layout-components.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not duplicate layout elements when navigating to 404', async ({ browser }) => {
    await openPage(browser, next, '/solutions/404')

    // Verify counts haven't changed - no duplication
    expect(await browser.locator('body').count()).toBe(1)
    expect(await browser.locator('#header').count()).toBe(1)
    expect(await browser.locator('#footer').count()).toBe(1)
  })
})
