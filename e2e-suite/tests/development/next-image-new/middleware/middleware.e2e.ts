// Ported from test/development/next-image-new/middleware/middleware.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Image with middleware in edge func', () => {
  const next = createNextApp({
    source: 'test/development/next-image-new/middleware/middleware.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not error', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect.poll(() => next.get<string>('cliOutput'), { timeout: 3_000 }).toContain('GET /')
    expect(await next.get<string>('cliOutput')).not.toContain(
      `'preload' is not exported from 'react-dom'`
    )
  })
})
