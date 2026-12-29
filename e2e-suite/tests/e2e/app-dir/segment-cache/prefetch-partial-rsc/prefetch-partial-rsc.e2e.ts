// Ported from test/e2e/app-dir/segment-cache/prefetch-partial-rsc/prefetch-partial-rsc.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('prefetch-partial-rsc', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/prefetch-partial-rsc/prefetch-partial-rsc.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('resolves after a client-side navigation', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#learn-link').click()
    // The old helper waited 5 s for the element of the page being navigated to.
    await browser.locator('#user').waitFor({ timeout: 5000 })
    await expect(browser.locator('#user')).toHaveText('user: Guest', { timeout: 3000 })
  })
})
