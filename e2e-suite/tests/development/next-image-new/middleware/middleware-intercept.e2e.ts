// Ported from test/development/next-image-new/middleware/middleware-intercept.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Image is intercepted by Middleware', () => {
  const next = createNextApp({
    source: 'test/development/next-image-new/middleware/middleware-intercept.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should find log from _next/image intercept', async ({ browser }) => {
    await openPage(browser, next, '/')

    await waitForIdleNetwork()

    await expect.poll(() => next.get<string>('cliOutput'), { timeout: 3_000 }).toContain('GET /')

    expect(await next.get<string>('cliOutput')).toContain(`x-_next-image: /small.jpg`)
  })
})
