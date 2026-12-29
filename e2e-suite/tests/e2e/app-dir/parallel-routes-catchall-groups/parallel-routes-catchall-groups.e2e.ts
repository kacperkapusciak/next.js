// Ported from test/e2e/app-dir/parallel-routes-catchall-groups/parallel-routes-catchall-groups.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('parallel-routes-catchall-groups', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/parallel-routes-catchall-groups/parallel-routes-catchall-groups.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should work without throwing any errors about conflicting paths', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(browser.locator('body')).toHaveText(/Home/, { timeout: 30_000 })
    await browser.locator('[href="/foo"]').click()
    // Foo has a page route defined, so we'd expect to see the page content
    await expect(browser.locator('body')).toHaveText(/Foo Page/, { timeout: 30_000 })
    await browser.back()

    // /bar doesn't have an explicit page path. (group-a) defines a catch-all slot with a separate root layout
    // that only renders a slot (ie no children). So we'd expect to see the fallback slot content
    await browser.locator('[href="/bar"]').click()
    await expect(browser.locator('body')).toHaveText(/Catcher/, { timeout: 30_000 })
  })
})
