// Ported from test/e2e/app-dir/server-action-headers-redirect/server-action-headers-redirect.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('server-action-headers-redirect', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/server-action-headers-redirect/server-action-headers-redirect.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('redirects after a server action that reads headers()', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#submit').click()

    await expect(browser).toHaveURL(/\/destination$/, { timeout: 3000 })
    await expect(browser.locator('#destination')).toHaveText('Success!', { timeout: 3000 })
  })
})
