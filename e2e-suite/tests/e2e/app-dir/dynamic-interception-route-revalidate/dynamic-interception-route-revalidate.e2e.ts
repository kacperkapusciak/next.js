// Ported from test/e2e/app-dir/dynamic-interception-route-revalidate/dynamic-interception-route-revalidate.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('dynamic-interception-route-revalidate', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/dynamic-interception-route-revalidate/dynamic-interception-route-revalidate.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should refresh the dynamic intercepted route when the interception route is revalidated', async ({
    browser,
  }) => {
    await openPage(browser, next, '/en')

    // trigger the interception
    await browser.locator("[href='/en/photos/1/view']").click()

    // verify we're on the intercepted page
    await browser.locator('#intercepted-page').waitFor()

    await expect(browser.locator('h2').first()).toHaveText('Photo Id: 1')

    // trigger the revalidate
    await browser.locator('button').first().click()

    // make sure the loading state fired
    await browser.locator('#loading').waitFor()

    // verify that we get a result from the server action
    await expect(browser.locator('#result')).toHaveText(/^Result: 0(\.\d+)?$/, { timeout: 3000 })

    // make sure we're still on the intercepted page
    await expect(browser.locator('#intercepted-page')).toBeAttached()

    // refresh the page to get the full (non-intercepted) page
    await browser.reload()

    await expect(browser.locator('#intercepted-page')).not.toBeAttached()
    await expect(browser.locator('#full-page')).toBeAttached()
  })
})
