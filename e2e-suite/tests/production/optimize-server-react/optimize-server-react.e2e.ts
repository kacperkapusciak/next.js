// Ported from test/production/optimize-server-react/optimize-server-react.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('optimize-server-react', { skip: isTurbopack && 'webpack only' }, () => {
  const next = createNextApp({
    source: 'test/production/optimize-server-react/optimize-server-react.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should work with useEffect', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('p').first()).toHaveText('hello world')
  })

  test('should optimize useEffect call on server side', async () => {
    const file = await next.call<string>('readFile', '.next/server/pages/index.js')
    expect(file).not.toContain('useEffect')
  })
})
