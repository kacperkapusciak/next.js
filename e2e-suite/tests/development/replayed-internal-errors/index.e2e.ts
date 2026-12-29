// Ported from test/development/replayed-internal-errors/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'

test.describe('Replaying internal errors', () => {
  const next = createNextApp({
    source: 'test/development/replayed-internal-errors/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not log the internal error thrown by redirect()', async ({ browser }) => {
    const EXPECTED_REPLAYED_MESSAGE = 'This error should get replayed'
    const OMITTED_ERROR_MESSAGE = 'NEXT_REDIRECT'

    await openPage(browser, next, '/', { recordLogs: true })

    await browser.locator('a[href="/will-redirect"]').click()
    await browser.locator('h1').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('h1').first()).toHaveText('Redirected', { timeout: 3_000 })

    const cliOutput = await next.get<string>('cliOutput')
    expect(cliOutput).toContain(EXPECTED_REPLAYED_MESSAGE)
    expect(cliOutput).not.toContain(OMITTED_ERROR_MESSAGE)

    // It'd be good to check for redbox here,
    // but it seems to disappear the first time we navigate to /target.
    // But checking console errors should be enough because they're closely tied

    const logs = await browserLogs(browser)

    expect(logs).toContain(
      expect.objectContaining({
        source: 'error',
        message: expect.stringContaining(EXPECTED_REPLAYED_MESSAGE),
      })
    )

    expect(logs).not.toContain(
      expect.objectContaining({
        source: 'error',
        message: expect.stringContaining(OMITTED_ERROR_MESSAGE),
      })
    )
  })

  test('should not log the internal error thrown by notFound()', async ({ browser }) => {
    const EXPECTED_REPLAYED_MESSAGE = 'This error should get replayed'
    const OMITTED_ERROR_MESSAGE = 'NEXT_NOT_FOUND'

    await openPage(browser, next, '/', { recordLogs: true })

    await browser.locator('a[href="/will-notfound"]').click()
    await browser.locator('h1').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('h1').first()).toHaveText('Not found', { timeout: 3_000 })

    const cliOutput = await next.get<string>('cliOutput')
    expect(cliOutput).toContain(EXPECTED_REPLAYED_MESSAGE)
    expect(cliOutput).not.toContain(OMITTED_ERROR_MESSAGE)

    // It'd be good to check for redbox here,
    // but it seems to disappear the first time we navigate to /target.
    // But checking console errors should be enough because they're closely tied

    const logs = await browserLogs(browser)

    expect(logs).toContain(
      expect.objectContaining({
        source: 'error',
        message: expect.stringContaining(EXPECTED_REPLAYED_MESSAGE),
      })
    )

    expect(logs).not.toContain(
      expect.objectContaining({
        source: 'error',
        message: expect.stringContaining(OMITTED_ERROR_MESSAGE),
      })
    )
  })
})
