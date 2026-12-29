// Ported from test/development/pages-dir/client-navigation/querystring.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Client navigation querystring', () => {
  const next = createNextApp({
    source: 'test/development/pages-dir/client-navigation/querystring.test.ts',
    setup: {
      files: fileRef('fixture'),
      env: {
        TEST_STRICT_NEXT_HEAD: String(true),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('with the same page but different querystring', () => {
    test('should navigate the page', async ({ browser }) => {
      await openPage(browser, next, '/nav/querystring?id=1')
      await browser.locator('#next-id-link').click()
      await browser.locator('.nav-id-2').waitFor({ timeout: 10_000 })

      await expect(browser.locator('p').first()).toHaveText('2')
    })

    test('should remove querystring', async ({ browser }) => {
      await openPage(browser, next, '/nav/querystring?id=1')
      await browser.locator('#main-page').click()
      await browser.locator('.nav-id-0').waitFor({ timeout: 10_000 })

      await expect(browser.locator('p').first()).toHaveText('0')
    })
  })

  test.describe('with querystring relative urls', () => {
    test('should work with Link', async ({ browser }) => {
      await openPage(browser, next, '/nav/query-only')
      await browser.locator('#link').click()

      await expect(browser.locator('#prop')).toHaveText('foo', { timeout: 30_000 })
    })

    test('should work with router.push', async ({ browser }) => {
      await openPage(browser, next, '/nav/query-only')
      await browser.locator('#router-push').click()

      await expect(browser.locator('#prop')).toHaveText('bar', { timeout: 30_000 })
    })

    test('should work with router.replace', async ({ browser }) => {
      await openPage(browser, next, '/nav/query-only')
      await browser.locator('#router-replace').click()

      await expect(browser.locator('#prop')).toHaveText('baz', { timeout: 30_000 })
    })

    test('router.replace with shallow=true shall not throw route cancelled errors', async ({
      browser,
    }) => {
      await openPage(browser, next, '/nav/query-only-shallow')
      await browser.locator('#router-replace').click()
      // the error occurs on every replace() after the first one
      await browser.locator('#router-replace').click()

      await expect(browser.locator('#routeState')).toHaveText('{"completed":2,"errors":0}', {
        timeout: 30_000,
      })
    })
  })
})
