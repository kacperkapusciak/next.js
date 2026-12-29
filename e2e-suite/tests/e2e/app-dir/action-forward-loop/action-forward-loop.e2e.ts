// Ported from test/e2e/app-dir/action-forward-loop/action-forward-loop.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('action forward loop prevention', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/action-forward-loop/action-forward-loop.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('renders the action-not-found error when a rewrite sends the action POST to a route that does not bundle it', async ({
    browser,
  }) => {
    await openPage(browser, next, '/with-action')
    await browser.locator('#run-action').click()
    await browser.locator('#action-not-found-error').waitFor({ timeout: 10_000 })
  })
})
