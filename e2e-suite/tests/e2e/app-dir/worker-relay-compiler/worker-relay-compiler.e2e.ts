// Ported from test/e2e/app-dir/worker-relay-compiler/worker-relay-compiler.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// Regression test for https://github.com/vercel/next.js/issues/96597
test.describe('worker-relay-compiler', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/worker-relay-compiler/worker-relay-compiler.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should compile a web worker while the relay transform is enabled', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(browser.locator('#worker-state')).toHaveText('hello from worker', {
      timeout: 3000,
    })
  })
})
