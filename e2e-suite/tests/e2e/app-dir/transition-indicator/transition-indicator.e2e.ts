// Ported from test/e2e/app-dir/transition-indicator/transition-indicator.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('transition-indicator', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/transition-indicator/transition-indicator.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // TODO: Find testing pattern to assert that the browser's pending indicator is shown
  // These tests are just instructions for manual testing

  test('displays while loading content without fallback', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('a[href="/slow-without-fallback"]').click()

    // shows pending indicator in browser tab while loading
    // Gets stuck due to usage of history.pushState
  })

  test('does not display while loading content with fallback', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('a[href="/slow-with-fallback"]').click()

    // fallback is shown, no pending indicator in browser tab
  })

  test('displays during any Transition that does not commit a pending state', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await browser.locator('button').first().click()

    // shows pending indicator in browser tab until increment is committed
  })
})
