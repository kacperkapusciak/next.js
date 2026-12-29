// Ported from test/development/link-with-encoding/link-with-encoding.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const expectQueryContentToAppear = (browser: Browser) =>
  expect
    .poll(() => browser.evaluate(() => !!document.querySelector('#query-content')), {
      timeout: 3_000,
    })
    .toBe(true)

test.describe('Link Component with Encoding', () => {
  const next = createNextApp({
    source: 'test/development/link-with-encoding/link-with-encoding.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('spaces', () => {
    test('should have correct query on SSR', async ({ browser }) => {
      await openPage(browser, next, encodeURI('/single/hello world '))
      await expect(browser.locator('#query-content')).toHaveText('{"slug":"hello world "}')
    })

    test('should have correct query on Router#push', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.evaluate(
        `window.next.router.push(
          { pathname: '/single/[slug]' },
          { pathname: encodeURI('/single/hello world ') }
        )`
      )
      await expectQueryContentToAppear(browser)
      await expect(browser.locator('#query-content')).toHaveText('{"slug":"hello world "}')
    })

    test('should have correct query on simple client-side <Link>', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#single-spaces').click()
      await expectQueryContentToAppear(browser)
      await expect(browser.locator('#query-content')).toHaveText('{"slug":"hello world "}')
    })
  })

  test.describe('percent', () => {
    test('should have correct query on SSR', async ({ browser }) => {
      await openPage(browser, next, encodeURI('/single/hello%world'))
      await expect(browser.locator('#query-content')).toHaveText('{"slug":"hello%world"}')
    })

    test('should have correct query on Router#push', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.evaluate(
        `window.next.router.push(
          { pathname: '/single/[slug]' },
          { pathname: encodeURI('/single/hello%world') }
        )`
      )
      await expectQueryContentToAppear(browser)
      await expect(browser.locator('#query-content')).toHaveText('{"slug":"hello%world"}')
    })

    test('should have correct query on simple client-side <Link>', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#single-percent').click()
      await expectQueryContentToAppear(browser)
      await expect(browser.locator('#query-content')).toHaveText('{"slug":"hello%world"}')
    })
  })

  test.describe('forward slash', () => {
    test('should have correct query on SSR', async ({ browser }) => {
      await openPage(browser, next, `/single/hello${encodeURIComponent('/')}world`)
      await expect(browser.locator('#query-content')).toHaveText('{"slug":"hello/world"}')
    })

    test('should have correct query on Router#push', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.evaluate(
        `window.next.router.push(
          { pathname: '/single/[slug]' },
          { pathname: '/single/hello${encodeURIComponent('/')}world' }
        )`
      )
      await expectQueryContentToAppear(browser)
      await expect(browser.locator('#query-content')).toHaveText('{"slug":"hello/world"}')
    })

    test('should have correct query on simple client-side <Link>', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#single-slash').click()
      await expectQueryContentToAppear(browser)
      await expect(browser.locator('#query-content')).toHaveText('{"slug":"hello/world"}')
    })
  })

  test.describe('double quote', () => {
    test('should have correct query on SSR', async ({ browser }) => {
      await openPage(browser, next, `/single/hello${encodeURIComponent('"')}world`)
      const text = await browser.locator('#query-content').textContent()
      expect(JSON.parse(text!)).toEqual({ slug: 'hello"world' })
    })

    test('should have correct query on Router#push', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.evaluate(
        `window.next.router.push(
          { pathname: '/single/[slug]' },
          { pathname: '/single/hello${encodeURIComponent('"')}world' }
        )`
      )
      await expectQueryContentToAppear(browser)
      const text = await browser.locator('#query-content').textContent()
      expect(JSON.parse(text!)).toEqual({ slug: 'hello"world' })
    })

    test('should have correct query on simple client-side <Link>', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#single-double-quote').click()
      await expectQueryContentToAppear(browser)
      const text = await browser.locator('#query-content').textContent()
      expect(JSON.parse(text!)).toEqual({ slug: 'hello"world' })
    })
  })

  test.describe('colon', () => {
    test('should have correct query on SSR', async ({ browser }) => {
      await openPage(browser, next, `/single/hello${encodeURIComponent(':')}world`)
      await expect(browser.locator('#query-content')).toHaveText('{"slug":"hello:world"}')
    })

    test('should have correct query on Router#push', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.evaluate(
        `window.next.router.push(
          { pathname: '/single/[slug]' },
          { pathname: '/single/hello${encodeURIComponent(':')}world' }
        )`
      )
      await expectQueryContentToAppear(browser)
      await expect(browser.locator('#query-content')).toHaveText('{"slug":"hello:world"}')
    })

    test('should have correct query on simple client-side <Link>', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#single-colon').click()
      await expectQueryContentToAppear(browser)
      await expect(browser.locator('#query-content')).toHaveText('{"slug":"hello:world"}')
    })

    test('should have correct parsing of url query params', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#url-param').click()
      const content = await browser.locator('#query-content').textContent()
      const query = JSON.parse(content!)
      expect(query).toHaveProperty('id', 'http://example.com/')
    })
  })
})
