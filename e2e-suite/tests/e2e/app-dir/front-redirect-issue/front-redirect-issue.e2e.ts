// Ported from test/e2e/app-dir/front-redirect-issue/front-redirect-issue.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app dir - front redirect issue', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/front-redirect-issue/front-redirect-issue.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should redirect', async ({ browser }) => {
    await openPage(browser, next, '/vercel-user')

    await browser.locator('#home-page').waitFor()
    await expect(browser.locator('h1')).toHaveText('Hello!')
    await expect(browser).toHaveURL(`${next.url}/vercel-user`)
  })
})
