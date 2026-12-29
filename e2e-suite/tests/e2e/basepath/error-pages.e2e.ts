// Ported from test/e2e/basepath/error-pages.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const readHtml = (browser: Browser) =>
  browser.evaluate<string>('document.documentElement.innerHTML')

test.describe('basePath', () => {
  const basePath = '/docs'

  const next = createNextApp({
    source: 'test/e2e/basepath/error-pages.test.ts',
    setup: {
      nextConfig: {
        basePath,
        onDemandEntries: {
          // Make sure entries are not getting disposed.
          maxInactiveAge: 1000 * 60 * 60,
        },
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('client-side navigation', () => {
    test('should navigate to /404 correctly client-side', async ({ browser }) => {
      await openPage(browser, next, `${basePath}/slug-1`)
      await expect.poll(() => readHtml(browser), { timeout: 30_000 }).toMatch(/slug-1/)

      await browser.evaluate('void next.router.push("/404", "/slug-2")')
      await expect
        .poll(() => readHtml(browser), { timeout: 30_000 })
        .toMatch(/page could not be found/)
      expect(await browser.evaluate('location.pathname')).toBe(`${basePath}/slug-2`)
    })

    test('should navigate to /_error correctly client-side', async ({ browser }) => {
      await openPage(browser, next, `${basePath}/slug-1`)
      await expect.poll(() => readHtml(browser), { timeout: 30_000 }).toMatch(/slug-1/)

      await browser.evaluate('void next.router.push("/_error", "/slug-2")')
      await expect
        .poll(() => readHtml(browser), { timeout: 30_000 })
        .toMatch(/page could not be found/)
      expect(await browser.evaluate('location.pathname')).toBe(`${basePath}/slug-2`)
    })
  })

  if (process.env.BROWSER_NAME === 'safari') {
    // currently only testing the above tests in safari
    // we can investigate testing more cases below if desired
    return
  }

  test('should not update URL for a 404', async ({ browser }) => {
    await openPage(browser, next, '/missing')

    const pathname = await browser.evaluate('window.location.pathname')
    expect(await browser.evaluate('window.next.router.asPath')).toBe('/missing')
    expect(pathname).toBe('/missing')
  })

  test('should handle 404 urls that start with basePath', async ({ browser }) => {
    await openPage(browser, next, `${basePath}hello`)

    expect(await browser.evaluate('window.next.router.asPath')).toBe(`${basePath}hello`)
    expect(await browser.evaluate('window.location.pathname')).toBe(`${basePath}hello`)
  })

  // TODO: this test has been passing incorrectly since the below check
  // wasn't being awaited. We need to investigate if this test is
  // correct or not.
  test(
    'should navigate back to a non-basepath 404 that starts with basepath',
    {
      skip: "TODO: passed incorrectly because its check wasn't awaited; investigate if it is correct",
    },
    async ({ browser }) => {
      await openPage(browser, next, `${basePath}hello`)
      await browser.evaluate('window.navigationMarker = true')
      await browser.evaluate('void window.next.router.push("/hello")')
      await browser.locator('#pathname').waitFor({ timeout: 10_000 })
      await browser.back()
      await expect
        .poll(() => browser.evaluate('window.location.pathname'), { timeout: 30_000 })
        .toBe(`${basePath}hello`)
      expect(await browser.evaluate('window.next.router.asPath')).toBe(`${basePath}hello`)
      expect(await browser.evaluate('window.navigationMarker')).toBe(true)
    }
  )

  test.describe('manually added basePath in application logic', () => {
    test('should 404 when manually adding basePath with <Link>', async ({ browser }) => {
      await openPage(browser, next, `${basePath}/invalid-manual-basepath`)
      await browser.evaluate('window.beforeNav = "hi"')
      await browser.locator('#other-page-link').click()

      await expect
        .poll(() => browser.evaluate('window.beforeNav'), { timeout: 3_000 })
        .not.toEqual('hi')

      await expect
        .poll(() => readHtml(browser), { timeout: 30_000 })
        .toMatch(/This page could not be found/)
    })

    // The pushes below end in a hard navigation, which would reject an
    // `evaluate` that waits for the router's promise.
    test('should 404 when manually adding basePath with router.push', async ({ browser }) => {
      await openPage(browser, next, `${basePath}/hello`)
      await browser.evaluate('window.beforeNav = "hi"')
      await browser.evaluate(`void window.next.router.push("${basePath}/other-page")`)

      await expect(async () => {
        expect(await browser.evaluate('window.beforeNav')).not.toEqual('hi')
        const html = await readHtml(browser)
        expect(html).toContain('This page could not be found')
      }).toPass({ timeout: 3_000, intervals: [500] })
    })

    test('should 404 when manually adding basePath with router.replace', async ({ browser }) => {
      await openPage(browser, next, `${basePath}/hello`)
      await browser.evaluate('window.beforeNav = "hi"')
      await browser.evaluate(`void window.next.router.replace("${basePath}/other-page")`)

      await expect(async () => {
        expect(await browser.evaluate('window.beforeNav')).not.toEqual('hi')
        const html = await readHtml(browser)
        expect(html).toContain('This page could not be found')
      }).toPass({ timeout: 3_000, intervals: [500] })
    })
  })

  test('should show 404 for page not under the /docs prefix', async () => {
    const text = await (await fetch(next.url + '/hello')).text()
    expect(text).not.toContain('Hello World')
    expect(text).toContain('This page could not be found')
  })
})
