// Ported from test/e2e/app-dir/instant-validation-client/instant-validation-client.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app dir - instant-validation-client', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/instant-validation-client/instant-validation-client.test.ts',
    setup: { skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should error when a client component exports instant', async ({ browser }) => {
    const expectedErrMsg = `"instant" is a route segment config and can only be used when the segment is a Server Component module. Remove the "use client" directive`

    if (isNextDev) {
      await next.call('start').catch(() => {})
      await openPage(browser, next, '/').catch(() => {})
      await expect.poll(() => next.cliOutput, { timeout: 3_000 }).toContain(expectedErrMsg)
    } else {
      const startError = await next.call('start').then(
        () => undefined,
        (error: Error) => error
      )
      expect(startError).toBeDefined()
      expect(await next.get<string>('cliOutput')).toContain(expectedErrMsg)
    }
  })
})
