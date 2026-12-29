// Ported from test/e2e/app-dir/unstable-rethrow/unstable-rethrow.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextStart = !isNextDev && process.env.NEXT_TEST_MODE !== 'deploy'

test.describe('unstable-rethrow', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/unstable-rethrow/unstable-rethrow.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should correctly trigger the not found page as not found', async ({ browser }) => {
    await openPage(browser, next, '/not-found-page')
    await expect(browser.locator('body')).toContainText('This page could not be found.')
  })

  test('should handle an internal error that gets propagated to the `cause` field', async ({
    browser,
  }) => {
    await openPage(browser, next, '/cause')
    await expect(browser.locator('body')).toContainText('hello world')
  })

  if (isNextStart) {
    test('should not log any errors at build time', async () => {
      expect(await next.get<string>('cliOutput')).toContain('[test assertion]: checking error')
      expect(await next.get<string>('cliOutput')).not.toContain('[test assertion]: error leaked')
    })

    test('should correctly mark the dynamic page as dynamic', async () => {
      expect(await next.get<string>('cliOutput')).toContain('ƒ /dynamic-error')
    })
  }
})
