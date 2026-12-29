// Ported from test/e2e/app-dir/proxy-runtime-nodejs/proxy-runtime-nodejs.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('proxy-runtime-nodejs', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/proxy-runtime-nodejs/proxy-runtime-nodejs.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should use nodejs runtime for proxy by default', async ({ browser }) => {
    await openPage(browser, next, '/foo')
    await expect(browser.locator('p').first()).toHaveText('hello world')
  })
})
