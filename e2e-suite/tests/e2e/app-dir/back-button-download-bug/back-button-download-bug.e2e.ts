// Ported from test/e2e/app-dir/back-button-download-bug/back-button-download-bug.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe(
  'app-dir back button download bug',
  { skip: "TODO-APP: fix test as it's failing randomly" },
  () => {
    test.describe('app-dir back button download bug', () => {
      const next = createNextApp({
        source: 'test/e2e/app-dir/back-button-download-bug/back-button-download-bug.test.ts',
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should redirect route when clicking link', async ({ browser }) => {
        await openPage(browser, next, '/')
        await browser.locator('#to-post-1').click()
        await expect(browser.locator('#post-page')).toHaveText('This is the post page', {
          timeout: 10_000,
        })

        await browser.back()

        await expect(browser.locator('#home-page')).toHaveText('Home!', { timeout: 10_000 })
      })
    })
  }
)
