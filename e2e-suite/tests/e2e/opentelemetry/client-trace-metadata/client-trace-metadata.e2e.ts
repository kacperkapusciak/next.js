// Ported from test/e2e/opentelemetry/client-trace-metadata/client-trace-metadata.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const spanIdTag = 'meta[name="my-parent-span-id"]'

async function readSpanId(browser: Browser) {
  await browser.locator(spanIdTag).first().waitFor({ state: 'attached', timeout: 5000 })
  return browser.evaluate(
    (selector: string) => document.querySelector(selector)!.getAttribute('content'),
    spanIdTag
  )
}

const hasSpanIdTag = (browser: Browser) =>
  browser.evaluate((selector: string) => document.querySelector(selector) !== null, spanIdTag)

test.describe('clientTraceMetadata', () => {
  const next = createNextApp({
    source: 'test/e2e/opentelemetry/client-trace-metadata/client-trace-metadata.test.ts',
    setup: {
      dependencies: {
        '@opentelemetry/api': '^1.8.0',
        '@opentelemetry/sdk-trace-node': '^1.21.0',
      },
      // This test sometimes takes longer than the default timeout, extending it bit longer
      // to avoid flakiness.
      startServerTimeout: 15_000,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (path: string) => (await fetch(next.url + path)).text()
  const render$ = async (path: string) => cheerio.load(await render(path))

  test.describe('app router', () => {
    test('should inject propagation data for a dynamically server-side-rendered page', async () => {
      const $ = await render$('/app-router/dynamic-page')
      const headHtml = $.html('head')
      expect(headHtml).toContain('<meta name="my-test-key-1" content="my-test-value-1">')
      expect(headHtml).toContain('<meta name="my-test-key-2" content="my-test-value-2">')
      expect(headHtml).toMatch(/<meta name="my-parent-span-id" content="[a-f0-9]{16}">/)
      expect(headHtml).not.toContain('non-metadata-key-3')
    })

    test('hard loading a dynamic page twice should yield different dynamic trace data', async ({
      browser,
    }) => {
      await openPage(browser, next, '/app-router/dynamic-page')
      const firstLoadSpanIdContent = await readSpanId(browser)

      await openPage(browser, next, '/app-router/dynamic-page')
      const secondLoadSpanIdContent = await readSpanId(browser)

      expect(firstLoadSpanIdContent).toMatch(/[a-f0-9]{16}/)
      expect(secondLoadSpanIdContent).toMatch(/[a-f0-9]{16}/)
      expect(firstLoadSpanIdContent).not.toBe(secondLoadSpanIdContent)
    })

    test('should only insert the client trace metadata once', async () => {
      const html = await render('/app-router/suspense')
      const matches = html.match(/meta name="my-test-key-1"/g)
      expect(matches?.length).toBe(1)
    })

    if (isNextDev) {
      test.describe('next dev only', () => {
        test('should inject propagation data for a statically server-side-rendered page', async () => {
          const $ = await render$('/app-router/static-page')
          const headHtml = $.html('head')
          expect(headHtml).toContain('<meta name="my-test-key-1" content="my-test-value-1">')
          expect(headHtml).toContain('<meta name="my-test-key-2" content="my-test-value-2">')
          expect(headHtml).toMatch(/<meta name="my-parent-span-id" content="[a-f0-9]{16}">/)
          expect(headHtml).not.toContain('non-metadata-key-3')
        })

        test('soft navigating to a dynamic page should not transform previous propagation data', async ({
          browser,
        }) => {
          await openPage(browser, next, '/app-router/static-page')

          const initialSpanIdTagContent = await readSpanId(browser)

          // We are in dev mode so the static page should contain propagation data
          expect(initialSpanIdTagContent).toMatch(/[a-f0-9]{16}/)

          await browser.locator('#go-to-dynamic-page').click()
          await browser.locator('#dynamic-page-header').waitFor({ timeout: 5000 })

          const updatedSpanIdTagContent = await readSpanId(browser)

          expect(initialSpanIdTagContent).toBe(updatedSpanIdTagContent)
        })

        test('soft navigating to a static page should not transform previous propagation data', async ({
          browser,
        }) => {
          await openPage(browser, next, '/app-router/static-page')

          const initialSpanIdTagContent = await readSpanId(browser)

          // We are in dev mode so the static page should contain propagation data
          expect(initialSpanIdTagContent).toMatch(/[a-f0-9]{16}/)

          await browser.locator('#go-to-static-page').click()
          await browser.locator('#static-page-2-header').waitFor({ timeout: 5000 })

          const updatedSpanIdTagContent = await readSpanId(browser)

          expect(initialSpanIdTagContent).toBe(updatedSpanIdTagContent)
        })
      })
    } else {
      test.describe('next start only', () => {
        test('should not inject propagation data for a statically server-side-rendered page', async () => {
          const $ = await render$('/app-router/static-page')
          const headHtml = $.html('head')
          expect(headHtml).not.toContain('<meta name="my-test-key-1" content="my-test-value-1">')
          expect(headHtml).not.toContain('<meta name="my-test-key-2" content="my-test-value-2">')
          expect(headHtml).not.toMatch(/<meta name="my-parent-span-id" content="[a-f0-9]{16}">/)
        })

        test('soft navigating to a dynamic page should not transform previous propagation data', async ({
          browser,
        }) => {
          await openPage(browser, next, '/app-router/static-page')

          await browser.locator('#static-page-header').waitFor({ timeout: 5000 })

          // We are in prod mode so we are not expecting propagation data to be present for a static page
          expect(await hasSpanIdTag(browser)).toBe(false)

          await browser.locator('#go-to-dynamic-page').click()
          await browser.locator('#dynamic-page-header').waitFor({ timeout: 5000 })

          // After the navigation, there should still be no meta tag with propagation data
          expect(await hasSpanIdTag(browser)).toBe(false)
        })

        test('soft navigating to a static page should not transform previous propagation data', async ({
          browser,
        }) => {
          await openPage(browser, next, '/app-router/static-page')

          await browser.locator('#static-page-header').waitFor({ timeout: 5000 })

          // We are in prod mode so we are not expecting propagation data to be present for a static page
          expect(await hasSpanIdTag(browser)).toBe(false)

          await browser.locator('#go-to-static-page').click()
          await browser.locator('#static-page-2-header').waitFor({ timeout: 5000 })

          // After the navigation, there should still be no meta tag with propagation data
          expect(await hasSpanIdTag(browser)).toBe(false)
        })
      })
    }
  })

  test.describe('pages router', () => {
    test('should inject propagation data for a dynamically server-side-rendered page', async () => {
      const $ = await render$('/pages-router/dynamic-page')
      const headHtml = $.html('head')
      expect(headHtml).toContain('<meta name="my-test-key-1" content="my-test-value-1">')
      expect(headHtml).toContain('<meta name="my-test-key-2" content="my-test-value-2">')
      expect(headHtml).toMatch(/<meta name="my-parent-span-id" content="[a-f0-9]{16}">/)
      expect(headHtml).not.toContain('non-metadata-key-3')
    })

    test('hard loading a dynamic page twice should yield different dynamic trace data', async ({
      browser,
    }) => {
      await openPage(browser, next, '/pages-router/dynamic-page')
      const firstLoadSpanIdContent = await readSpanId(browser)

      await openPage(browser, next, '/pages-router/dynamic-page')
      const secondLoadSpanIdContent = await readSpanId(browser)

      expect(firstLoadSpanIdContent).toMatch(/[a-f0-9]{16}/)
      expect(secondLoadSpanIdContent).toMatch(/[a-f0-9]{16}/)
      expect(firstLoadSpanIdContent).not.toBe(secondLoadSpanIdContent)
    })

    if (isNextDev) {
      test.describe('next dev only', () => {
        test('should inject propagation data for a statically server-side-rendered page', async () => {
          const $ = await render$('/pages-router/static-page')
          const headHtml = $.html('head')
          expect(headHtml).toContain('<meta name="my-test-key-1" content="my-test-value-1">')
          expect(headHtml).toContain('<meta name="my-test-key-2" content="my-test-value-2">')
          expect(headHtml).toMatch(/<meta name="my-parent-span-id" content="[a-f0-9]{16}">/)
          expect(headHtml).not.toContain('non-metadata-key-3')
        })

        test('soft navigating to a dynamic page should not transform previous propagation data', async ({
          browser,
        }) => {
          await openPage(browser, next, '/pages-router/static-page')

          const initialSpanIdTagContent = await readSpanId(browser)

          // We are in dev mode so the static page should contain propagation data
          expect(initialSpanIdTagContent).toMatch(/[a-f0-9]{16}/)

          await browser.locator('#go-to-dynamic-page').click()
          await browser.locator('#dynamic-page-header').waitFor({ timeout: 5000 })

          const updatedSpanIdTagContent = await readSpanId(browser)

          expect(initialSpanIdTagContent).toBe(updatedSpanIdTagContent)
        })

        test('soft navigating to a static page should not transform previous propagation data', async ({
          browser,
        }) => {
          await openPage(browser, next, '/pages-router/static-page')

          const initialSpanIdTagContent = await readSpanId(browser)

          // We are in dev mode so the static page should contain propagation data
          expect(initialSpanIdTagContent).toMatch(/[a-f0-9]{16}/)

          await browser.locator('#go-to-static-page').click()
          await browser.locator('#static-page-2-header').waitFor({ timeout: 5000 })

          const updatedSpanIdTagContent = await readSpanId(browser)

          expect(initialSpanIdTagContent).toBe(updatedSpanIdTagContent)
        })
      })
    } else {
      test.describe('next start only', () => {
        test('should not inject propagation data for a statically server-side-rendered page', async () => {
          const $ = await render$('/pages-router/static-page')
          const headHtml = $.html('head')
          expect(headHtml).not.toContain('<meta name="my-test-key-1" content="my-test-value-1">')
          expect(headHtml).not.toContain('<meta name="my-test-key-2" content="my-test-value-2">')
          expect(headHtml).not.toMatch(/<meta name="my-parent-span-id" content="[a-f0-9]{16}">/)
        })

        test('soft navigating to a dynamic page should not transform previous propagation data', async ({
          browser,
        }) => {
          await openPage(browser, next, '/pages-router/static-page')

          await browser.locator('#static-page-header').waitFor({ timeout: 5000 })

          // We are in prod mode so we are not expecting propagation data to be present for a static page
          expect(await hasSpanIdTag(browser)).toBe(false)

          await browser.locator('#go-to-dynamic-page').click()
          await browser.locator('#dynamic-page-header').waitFor({ timeout: 5000 })

          // After the navigation, there should still be no meta tag with propagation data
          expect(await hasSpanIdTag(browser)).toBe(false)
        })

        test('soft navigating to a static page should not transform previous propagation data', async ({
          browser,
        }) => {
          await openPage(browser, next, '/pages-router/static-page')

          await browser.locator('#static-page-header').waitFor({ timeout: 5000 })

          // We are in prod mode so we are not expecting propagation data to be present for a static page
          expect(await hasSpanIdTag(browser)).toBe(false)

          await browser.locator('#go-to-static-page').click()
          await browser.locator('#static-page-2-header').waitFor({ timeout: 5000 })

          // After the navigation, there should still be no meta tag with propagation data
          expect(await hasSpanIdTag(browser)).toBe(false)
        })
      })
    }
  })
})
