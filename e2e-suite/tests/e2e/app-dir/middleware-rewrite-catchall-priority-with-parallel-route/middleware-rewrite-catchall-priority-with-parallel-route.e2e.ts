// Ported from test/e2e/app-dir/middleware-rewrite-catchall-priority-with-parallel-route/middleware-rewrite-catchall-priority-with-parallel-route.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-dir - middleware rewrite with catch-all and parallel routes', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/middleware-rewrite-catchall-priority-with-parallel-route/middleware-rewrite-catchall-priority-with-parallel-route.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('payment route', () => {
    test('should rewrite to the specific page instead of the catch-all with parallel route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/payment/test')

      await expect(browser.locator('#specific-page')).toHaveText('payment whoops')
      expect(await browser.url()).toBe(next.url + '/payment/test')
    })

    test('should redirect to the specific page instead of the catch-all with parallel route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/payment/test?redirect=true')

      await expect(browser.locator('#specific-page')).toHaveText('payment whoops')
      expect(await browser.url()).toBe(next.url + '/payment/whoops')
    })
  })

  test.describe('anotherRoute', () => {
    test('should rewrite to the specific page instead of the catch-all without parallel route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/anotherRoute/test')

      await expect(browser.locator('#specific-page')).toHaveText('anotherRoute whoops')
      expect(await browser.url()).toBe(next.url + '/anotherRoute/test')
    })

    test('should redirect to the specific page instead of the catch-all without parallel route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/anotherRoute/test?redirect=true')

      await expect(browser.locator('#specific-page')).toHaveText('anotherRoute whoops')
      expect(await browser.url()).toBe(next.url + '/anotherRoute/whoops')
    })
  })
})
