// Ported from test/e2e/app-dir/navigation-with-queued-actions/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('actions', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/navigation-with-queued-actions/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('works', async ({ browser }) => {
    await openPage(browser, next, '/')

    // In dev, the dev tools overlay adds a second button after the page's own.
    await browser.locator('button').first().click()

    await expect(browser.locator('#action-state')).toHaveText('done')
  })
})
