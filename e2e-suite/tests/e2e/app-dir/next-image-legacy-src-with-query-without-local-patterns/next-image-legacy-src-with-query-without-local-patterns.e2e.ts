// Ported from test/e2e/app-dir/next-image-legacy-src-with-query-without-local-patterns/next-image-legacy-src-with-query-without-local-patterns.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const message =
  'Image with src "/test.png?v=1" is using a query string which is not configured in images.localPatterns.\nRead more: https://nextjs.org/docs/messages/next-image-unconfigured-localpatterns'

test.describe('next-image-legacy-src-with-query-without-local-patterns', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/next-image-legacy-src-with-query-without-local-patterns/next-image-legacy-src-with-query-without-local-patterns.test.ts',
    setup: { skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should throw error for relative image with query without localPatterns for legacy Image', async ({
    browser,
  }) => {
    if (isNextDev) {
      await next.call('start')
      await openPage(browser, next, '/')
      expect(await next.get<string>('cliOutput')).toContain(message)
    } else {
      const started = await next.call('start').then(
        () => true,
        () => false
      )
      expect(started).toBe(false)
      const output = await next.get<string>('cliOutput')
      // Deployment build logs prefix each line with an ISO timestamp.
      const cliOutput =
        process.env.NEXT_TEST_MODE === 'deploy'
          ? output.replace(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z {2}/gm, '')
          : output
      expect(cliOutput).toContain(message)
    }
  })
})
