// Ported from test/e2e/use-router-with-rewrites/use-router-with-rewrites.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('use-router-with-rewrites', () => {
  const next = createNextApp({
    source: 'test/e2e/use-router-with-rewrites/use-router-with-rewrites.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should preserve current pathname when using useRouter.push with rewrites', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.locator('#router-push').click()

    await expect(browser).toHaveURL(next.url + '/?param=1')
  })

  test('should preserve current pathname when using useRouter.replace with rewrites', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.locator('#router-replace').click()

    await expect(browser).toHaveURL(next.url + '/?param=1')
  })

  test('should preserve current pathname when using Link with rewrites', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('a').first().click()

    await expect(browser).toHaveURL(next.url + '/?param=1')
  })

  test.describe('rewrite to another segment', () => {
    test('should preserve current pathname when using useRouter.push with rewrites on dynamic route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/rewrite-to-another-segment/0')
      await browser.locator('#router-push').click()

      await expect(browser).toHaveURL(next.url + '/rewrite-to-another-segment/0?id=1')
    })

    test('should preserve current pathname when using useRouter.replace with rewrites on dynamic route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/rewrite-to-another-segment/0')
      await browser.locator('#router-replace').click()

      await expect(browser).toHaveURL(next.url + '/rewrite-to-another-segment/0?id=2')
    })

    test('should preserve current pathname when using Link with rewrites on dynamic route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/rewrite-to-another-segment/0')
      await browser.locator('a').first().click()

      await expect(browser).toHaveURL(next.url + '/rewrite-to-another-segment/0?id=3')
    })
  })

  // This is an edge case where rewrite won't work as expected due to trade-off,
  // but interpolates the query instead.
  test.describe('rewrite to same segment', () => {
    test('should preserve current pathname when using useRouter.push with rewrites on dynamic route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/rewrite-to-same-segment/0')
      await browser.locator('#router-push').click()

      await expect(browser.locator('p').first()).toHaveText('1', { timeout: 3000 })
      const url = new URL(await browser.url())
      expect(url.pathname + url.search).toBe('/rewrite-to-same-segment/1')
    })

    test('should preserve current pathname when using useRouter.replace with rewrites on dynamic route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/rewrite-to-same-segment/0')
      await browser.locator('#router-replace').click()

      await expect(browser.locator('p').first()).toHaveText('2', { timeout: 3000 })
      const url = new URL(await browser.url())
      expect(url.pathname + url.search).toBe('/rewrite-to-same-segment/2')
    })

    test('should preserve current pathname when using Link with rewrites on dynamic route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/rewrite-to-same-segment/0')
      await browser.locator('a').first().click()

      await expect(browser.locator('p').first()).toHaveText('3', { timeout: 3000 })
      const url = new URL(await browser.url())
      expect(url.pathname + url.search).toBe('/rewrite-to-same-segment/3')
    })
  })
})
