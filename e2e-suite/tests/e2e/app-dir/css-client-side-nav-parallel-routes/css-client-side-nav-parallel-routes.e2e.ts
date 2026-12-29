// Ported from test/e2e/app-dir/css-client-side-nav-parallel-routes/css-client-side-nav-parallel-routes.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('css-client-side-nav-parallel-routes', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/css-client-side-nav-parallel-routes/css-client-side-nav-parallel-routes.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should apply styles after navigation', async ({ browser }) => {
    await openPage(browser, next, '/source')
    await browser.locator('a').click()

    // transition might not be instant so we wrap in retry
    // The source does not await this retry; e2e requires it.
    await expect
      .poll(
        () =>
          browser.evaluate(() =>
            ['#global', '#module'].map(
              (selector) => getComputedStyle(document.querySelector(selector)!).backgroundColor
            )
          ),
        { timeout: 3000 }
      )
      .toEqual(['rgb(0, 255, 0)', 'rgb(0, 255, 0)'])
  })
})
