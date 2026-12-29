// Ported from test/e2e/app-dir/treeshake-client/treeshake-client.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// A pure client reexport can have its evaluation fragment pruned. Its facade
// must expose the same references to the graph and codegen so the removed
// dependency does not leave an import to a fragment without a module ID.
test.describe('treeshake-client', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/treeshake-client/treeshake-client.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('builds a client re-export of a side-effect-free external barrel', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#motion')).toHaveText('k')
  })
})
