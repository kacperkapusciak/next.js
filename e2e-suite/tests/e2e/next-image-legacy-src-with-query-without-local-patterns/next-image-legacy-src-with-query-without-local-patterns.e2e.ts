// Ported from test/e2e/next-image-legacy-src-with-query-without-local-patterns/next-image-legacy-src-with-query-without-local-patterns.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('next-image-legacy-src-with-query-without-local-patterns', () => {
  const next = createNextApp({
    source:
      'test/e2e/next-image-legacy-src-with-query-without-local-patterns/next-image-legacy-src-with-query-without-local-patterns.test.ts',
    setup: {
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test(
    'should throw error for relative image with query without localPatterns for legacy Image',
    { timeout: 240_000 },
    async ({ browser }) => {
      if (isNextDev) {
        await next.call('start')
        await openPage(browser, next, '/')
        expect(await next.get<string>('cliOutput')).toContain(
          'Image with src "/test.png?v=1" is using a query string which is not configured in images.localPatterns.\nRead more: https://nextjs.org/docs/messages/next-image-unconfigured-localpatterns'
        )
      } else {
        const error = await next.call('start').then(
          () => undefined,
          (reason: Error) => reason
        )
        expect(error).toBeDefined()
        const cliOutput = await next.get<string>('cliOutput')
        expect(cliOutput).toContain(
          'Image with src "/test.png?v=1" is using a query string which is not configured in images.localPatterns.\nRead more: https://nextjs.org/docs/messages/next-image-unconfigured-localpatterns'
        )
      }
    }
  )
})
