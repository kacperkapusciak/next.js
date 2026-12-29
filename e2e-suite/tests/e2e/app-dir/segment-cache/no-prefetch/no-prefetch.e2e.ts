// Ported from test/e2e/app-dir/segment-cache/no-prefetch/no-prefetch.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('navigating without a prefetch', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/no-prefetch/no-prefetch.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('can show a loading boundary from the dynamic response', async ({ browser }) => {
    await openPage(browser, next, '/')

    // Navigate to a dynamic page with a `loading.tsx` without a prefetch.
    await browser.locator('a[href="/with-loading"]').click()

    // The page suspends on the client, so we should display the `loading` that we got from the dynamic response.
    const loading = browser.locator('#loading-component')
    await loading.waitFor({ timeout: 5000 })
    await expect(loading).toContainText('Loading...', { timeout: 3000 })
  })
})
