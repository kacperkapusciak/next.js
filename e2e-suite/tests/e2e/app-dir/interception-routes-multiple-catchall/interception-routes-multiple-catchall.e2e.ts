// Ported from test/e2e/app-dir/interception-routes-multiple-catchall/interception-routes-multiple-catchall.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('interception-routes-multiple-catchall', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/interception-routes-multiple-catchall/interception-routes-multiple-catchall.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('multi-param catch-all', () => {
    test('should intercept when navigating to the same path with route interception', async ({
      browser,
    }) => {
      await openPage(browser, next, '/templates/multi/slug')
      await browser.locator("[href='/showcase/multi/slug']").click()
      await browser.locator('#intercepting-page').waitFor()
    })

    test('should intercept when navigating to a single param path', async ({ browser }) => {
      await openPage(browser, next, '/templates/multi/slug')
      await browser.locator("[href='/showcase/single']").click()
      await browser.locator('#intercepting-page').waitFor()
    })

    test('should intercept when navigating to a multi-param path', async ({ browser }) => {
      await openPage(browser, next, '/templates/multi/slug')
      await browser.locator("[href='/showcase/another/slug']").click()
      await browser.locator('#intercepting-page').waitFor()
    })
  })

  test.describe('single param catch-all', () => {
    test('should intercept when navigating to a multi-param path', async ({ browser }) => {
      await openPage(browser, next, '/templates/single')
      await browser.locator("[href='/showcase/another/slug']").click()
      await browser.locator('#intercepting-page').waitFor()
    })

    test('should intercept when navigating to a single param path', async ({ browser }) => {
      await openPage(browser, next, '/templates/single')
      // "To Same Path" and "To Single Path" have the same target here.
      await browser.locator("[href='/showcase/single']").first().click()
      await browser.locator('#intercepting-page').waitFor()
    })
  })
})
