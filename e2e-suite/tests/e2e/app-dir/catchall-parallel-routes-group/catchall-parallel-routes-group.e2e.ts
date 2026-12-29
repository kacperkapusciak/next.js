// Ported from test/e2e/app-dir/catchall-parallel-routes-group/catchall-parallel-routes-group.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('catchall-parallel-routes-group', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/catchall-parallel-routes-group/catchall-parallel-routes-group.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (!isNextDev && process.env.NEXT_TEST_MODE !== 'deploy') {
    test('orders the canonical page last in the app path routes manifest', async () => {
      const manifest = JSON.parse(
        await next.call<string>('readFile', '.next/app-path-routes-manifest.json')
      )
      const entries = Object.entries(manifest)
        .filter(([, pathname]) => pathname === '/[...catchAll]')
        .map(([entry]) => entry)

      expect(entries).toEqual(['/[...catchAll]/@slot/(group)/page', '/[...catchAll]/page'])
    })
  }

  test('should work without throwing any errors about invalid pages', async ({ browser }) => {
    await openPage(browser, next, '/')

    const body = browser.locator('body')
    await body.waitFor({ timeout: 5_000 })
    await expect(body).toHaveText(/Root Page/, { timeout: 3_000 })
    await browser.locator('[href="/foobar"]').first().click()

    // catch all matches page, but also slot with layout and group
    await expect(body).toHaveText(/Catch-all Page/, { timeout: 3_000 })
    await expect(body).toHaveText(/Catch-all Slot Group Page/, { timeout: 3_000 })
  })
})
