// Ported from test/development/pages-dir/client-navigation/as-path.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const readRouterQuery = async (browser: Browser) =>
  JSON.parse((await browser.locator('#router-query').textContent())!)

test.describe('Client navigation with asPath', () => {
  const next = createNextApp({
    source: 'test/development/pages-dir/client-navigation/as-path.test.ts',
    setup: {
      files: fileRef('fixture'),
      env: {
        TEST_STRICT_NEXT_HEAD: String(true),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('inside getInitialProps', () => {
    test('should show the correct asPath with a Link with as prop', async ({ browser }) => {
      await openPage(browser, next, '/nav')
      await browser.locator('#as-path-link').click()
      await browser.locator('.as-path-content').waitFor()
      await expect(browser.locator('.as-path-content')).toHaveText('/as/path')
    })

    test('should show the correct asPath with a Link without the as prop', async ({ browser }) => {
      await openPage(browser, next, '/nav')
      await browser.locator('#as-path-link-no-as').click()
      await browser.locator('.as-path-content').waitFor()
      await expect(browser.locator('.as-path-content')).toHaveText('/nav/as-path')
    })
  })

  test.describe('with next/router', () => {
    test('should show the correct asPath', async ({ browser }) => {
      await openPage(browser, next, '/nav')
      await browser.locator('#as-path-using-router-link').click()
      await browser.locator('.as-path-content').waitFor()
      await expect(browser.locator('.as-path-content')).toHaveText('/nav/as-path-using-router')
    })

    test('should navigate an absolute url on push', async ({ browser }) => {
      await openPage(browser, next, `/absolute-url?port=${new URL(next.url).port}`)
      await browser.locator('#router-push').click()
      await expect
        .poll(() => browser.evaluate(() => window.location.origin), { timeout: 30_000 })
        .toBe('https://vercel.com')
    })

    test('should navigate an absolute url on replace', async ({ browser }) => {
      await openPage(browser, next, `/absolute-url?port=${new URL(next.url).port}`)
      await browser.locator('#router-replace').click()
      await expect
        .poll(() => browser.evaluate(() => window.location.origin), { timeout: 30_000 })
        .toBe('https://vercel.com')
    })

    test('should navigate an absolute local url on push', async ({ browser }) => {
      await openPage(browser, next, `/absolute-url?port=${new URL(next.url).port}`)
      await browser.evaluate('(window._didNotNavigate = true)')
      await browser.locator('#router-local-push').click()
      await browser.locator('.nav-about').waitFor()
      await expect(browser.locator('p').first()).toHaveText('This is the about page.')
      expect(await browser.evaluate('window._didNotNavigate')).toBe(true)
    })

    test('should navigate an absolute local url on replace', async ({ browser }) => {
      await openPage(browser, next, `/absolute-url?port=${new URL(next.url).port}`)
      await browser.evaluate('(window._didNotNavigate = true)')
      await browser.locator('#router-local-replace').click()
      await browser.locator('.nav-about').waitFor()
      await expect(browser.locator('p').first()).toHaveText('This is the about page.')
      expect(await browser.evaluate('window._didNotNavigate')).toBe(true)
    })
  })

  test.describe('with next/link', () => {
    test('should use pushState with same href and different asPath', async ({ browser }) => {
      await openPage(browser, next, '/nav/as-path-pushstate')
      await browser.locator('#hello').click()
      await browser.locator('#something-hello').waitFor()
      const queryOne = await readRouterQuery(browser)
      expect(queryOne.something).toBe('hello')

      await browser.locator('#same-query').click()
      await browser.locator('#something-same-query').waitFor()
      const queryTwo = await readRouterQuery(browser)
      expect(queryTwo.something).toBe('hello')

      await browser.back()
      await browser.locator('#something-hello').waitFor()
      const queryThree = await readRouterQuery(browser)
      expect(queryThree.something).toBe('hello')

      await browser.locator('#else').click()
      await browser.locator('#something-else').waitFor()
      await browser.locator('#hello2').click()
      await browser.locator('#nav-as-path-pushstate').waitFor()

      await browser.back()
      await browser.locator('#something-else').waitFor()
      const queryFour = await readRouterQuery(browser)
      expect(queryFour.something).toBe(undefined)
    })

    test('should detect asPath query changes correctly', async ({ browser }) => {
      await openPage(browser, next, '/nav/as-path-query')
      await browser.locator('#hello').click()
      await browser.locator('#something-hello-something-hello').waitFor()
      const queryOne = await readRouterQuery(browser)
      expect(queryOne.something).toBe('hello')

      await browser.locator('#hello2').click()
      await browser.locator('#something-hello-something-else').waitFor()
      const queryTwo = await readRouterQuery(browser)
      expect(queryTwo.something).toBe('else')
    })
  })
})
