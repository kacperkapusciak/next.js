// Ported from test/e2e/i18n-support-fallback-rewrite-legacy/i18n-support-fallback-rewrite-legacy.test.ts
import url from 'node:url'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const readRouter = async (browser: Browser) =>
  JSON.parse((await browser.locator('#router').textContent())!)

test.describe('i18n Support Fallback Rewrite Legacy', () => {
  const next = createNextApp({
    source:
      'test/e2e/i18n-support-fallback-rewrite-legacy/i18n-support-fallback-rewrite-legacy.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not rewrite for index page', async ({ browser }) => {
    for (const [pathname, query] of [
      ['/', {}],
      ['/en', {}],
      ['/fr', {}],
      ['/', { hello: 'world' }],
      ['/en', { hello: 'world' }],
      ['/fr', { hello: 'world' }],
    ] as const) {
      const asPath = url.format({ pathname, query })
      await openPage(browser, next, asPath)

      const expected = {
        index: true,
        pathname: '/',
        asPath: url.format({ pathname: '/', query }),
        query,
      }
      expect(await readRouter(browser)).toEqual(expected)

      await expect.poll(() => readRouter(browser), { timeout: 3_000 }).toEqual(expected)
    }
  })

  test('should not rewrite for dynamic page', async ({ browser }) => {
    for (const [pathname, query] of [
      ['/dynamic/first', {}],
      ['/en/dynamic/first', {}],
      ['/fr/dynamic/first', {}],
      ['/dynamic/first', { hello: 'world' }],
      ['/en/dynamic/first', { hello: 'world' }],
      ['/fr/dynamic/first', { hello: 'world' }],
    ] as const) {
      const asPath = url.format({ pathname, query })
      await openPage(browser, next, asPath)

      const expected = {
        dynamic: true,
        pathname: '/dynamic/[slug]',
        asPath: url.format({ pathname: '/dynamic/first', query }),
        query: {
          ...query,
          slug: 'first',
        },
      }
      expect(await readRouter(browser)).toEqual(expected)

      await expect.poll(() => readRouter(browser), { timeout: 3_000 }).toEqual(expected)
    }
  })
})
