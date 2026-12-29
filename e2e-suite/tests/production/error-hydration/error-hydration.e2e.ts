// Ported from test/production/error-hydration/error-hydration.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'

test.describe('error-hydration', () => {
  const next = createNextApp({
    source: 'test/production/error-hydration/error-hydration.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not log server-side errors', async ({ browser }) => {
    await openPage(browser, next, '/with-error', { recordLogs: true })
    const messages = await browserLogs(browser)

    expect(messages).not.toEqual(
      expect.arrayContaining([
        {
          message: expect.stringContaining('Error: custom error'),
          source: 'error',
        },
      ])
    )
  })

  test('should not invoke the error page getInitialProps client-side for server-side errors', async ({
    browser,
  }) => {
    await openPage(browser, next, '/with-error')

    expect(
      await browser.evaluate('typeof window.__ERROR_PAGE_GET_INITIAL_PROPS_INVOKED_CLIENT_SIDE__')
    ).toBe('undefined')
  })

  // The source does not await the `retry` in the next two tests, so its checks
  // never ran to the end. They are awaited here.
  test('should log a message for client-side errors, including the full, custom error', async ({
    browser,
  }) => {
    await openPage(browser, next, '/no-error', { recordLogs: true })
    await browser.locator('a').click()

    await expect
      .poll(() => browserLogs(browser), { timeout: 3_000 })
      .toEqual(
        expect.arrayContaining([
          {
            message: expect.stringContaining('Error: custom error'),
            source: 'error',
          },
          {
            message: expect.stringContaining(
              'A client-side exception has occurred, see here for more info'
            ),
            source: 'error',
          },
        ])
      )
  })

  test("invokes _error's getInitialProps for client-side errors", async ({ browser }) => {
    await openPage(browser, next, '/no-error')
    await browser.locator('a').click()

    await expect
      .poll(() => browser.evaluate('window.__ERROR_PAGE_GET_INITIAL_PROPS_INVOKED_CLIENT_SIDE__'), {
        timeout: 3_000,
      })
      .toBe(true)
  })
})
