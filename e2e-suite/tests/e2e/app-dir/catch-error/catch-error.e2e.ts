// Ported from test/e2e/app-dir/catch-error/catch-error.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-dir - catchError', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/catch-error/catch-error.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should recover Client Component error after reset', async ({ browser }) => {
    await openPage(browser, next, '/client-component')
    const trigger = browser.locator('#error-trigger-button')
    const message = browser.locator('#error-boundary-message')

    // Try triggering and resetting a few times in a row
    for (let i = 0; i < 5; i++) {
      await trigger.click()
      await message.waitFor({ timeout: 10_000 })

      await expect(message).toHaveText('this is a test')

      await browser.locator('#reset').click()
      await trigger.waitFor({ timeout: 10_000 })

      await expect(trigger).toHaveText('Trigger Error!')
    }
  })

  test('should recover Client Component error after retry', async ({ browser }) => {
    await openPage(browser, next, '/client-component')
    const trigger = browser.locator('#error-trigger-button')
    const message = browser.locator('#error-boundary-message')

    // Try triggering and retrying a few times in a row
    for (let i = 0; i < 5; i++) {
      await trigger.click()
      await message.waitFor({ timeout: 10_000 })

      await expect(message).toHaveText('this is a test')

      await browser.locator('#retry').click()
      await trigger.waitFor({ timeout: 10_000 })

      await expect(trigger).toHaveText('Trigger Error!')
    }
  })

  test('should recover Server Component error after retry', async ({ browser }) => {
    await openPage(browser, next, '/server-component')

    await expect(browser.locator('#error-boundary-message')).toHaveText(
      next.isNextDev
        ? 'this is a test'
        : 'Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'
    )

    await browser.locator('#retry').click()
    await browser.locator('#recover').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#recover')).toHaveText('Recovered')
  })

  test('should render fallback when undefined is thrown from a Client Component', async ({
    browser,
  }) => {
    await openPage(browser, next, '/client-component/throw-undefined')

    await browser.locator('#error-trigger-button').click()
    await browser.locator('#error-boundary-message').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#error-boundary-message')).toHaveText(
      'An error occurred: undefined'
    )
  })

  test('should render fallback when null is thrown from a Client Component', async ({
    browser,
  }) => {
    await openPage(browser, next, '/client-component/throw-null')

    await browser.locator('#error-trigger-button').click()
    await browser.locator('#error-boundary-message').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#error-boundary-message')).toHaveText('An error occurred: null')
  })

  test('should render fallback when undefined is thrown from a Server Component', async ({
    browser,
  }) => {
    await openPage(browser, next, '/server-component/throw-undefined')
    // non-error values thrown during rendering get wrapped in an Error when transported over RSC.
    await browser.locator('#error-boundary-message').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#error-boundary-message')).toHaveText(
      next.isNextDev
        ? 'An error occurred: Error: undefined'
        : 'An error occurred: Error: Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'
    )
  })

  test('should render fallback when null is thrown from a Server Component', async ({
    browser,
  }) => {
    await openPage(browser, next, '/server-component/throw-null')
    // non-error values thrown during rendering get wrapped in an Error when transported over RSC.
    await browser.locator('#error-boundary-message').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#error-boundary-message')).toHaveText(
      next.isNextDev
        ? 'An error occurred: Error: null'
        : 'An error occurred: Error: Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'
    )
  })

  test('should recover after reset on Pages Router', async ({ browser }) => {
    await openPage(browser, next, '/pages-router')

    await browser.locator('#pages-trigger').click()
    await browser.locator('#pages-error-message').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#pages-error-message')).toHaveText('this is a pages test')

    await browser.evaluate(`document.getElementById('pages-reset')?.click()`)
    await browser.locator('#pages-trigger').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#pages-trigger')).toHaveText('Trigger Error!')
  })

  test('should throw when retry is called on Pages Router', async ({ browser }) => {
    await openPage(browser, next, '/pages-router')

    await browser.locator('#pages-trigger').click()
    await browser.locator('#pages-error-message').waitFor({ timeout: 10_000 })

    await browser.evaluate(`document.getElementById('pages-retry')?.click()`)
    await browser.locator('#pages-retry-error').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#pages-retry-error')).toHaveText(
      '`retry()` can only be used in the App Router. Use `reset()` in the Pages Router.'
    )
  })
})
