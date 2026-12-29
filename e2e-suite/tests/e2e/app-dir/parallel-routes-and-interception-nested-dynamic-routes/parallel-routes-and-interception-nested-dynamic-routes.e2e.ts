// Ported from test/e2e/app-dir/parallel-routes-and-interception-nested-dynamic-routes/parallel-routes-and-interception-nested-dynamic-routes.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('parallel-routes-and-interception-nested-dynamic-routes', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/parallel-routes-and-interception-nested-dynamic-routes/parallel-routes-and-interception-nested-dynamic-routes.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should intercept the route for nested dynamic routes', async ({ browser }) => {
    await openPage(browser, next, '/1/1')
    await expect(browser.locator('h1')).toHaveText('foo id 1, bar id 1')
    await browser.locator('a').click()

    // Should intercept the route.
    await expect(browser.locator('p')).toHaveText('intercepted!', { timeout: 10_000 })
    // Should preserve the previous component.
    await expect(browser.locator('h1')).toHaveText('foo id 1, bar id 1')

    await browser.reload()
    // Should display the correct /baz_id/1 content.
    await expect(browser.locator('p')).toHaveText('baz_id/1', { timeout: 10_000 })
  })
})
