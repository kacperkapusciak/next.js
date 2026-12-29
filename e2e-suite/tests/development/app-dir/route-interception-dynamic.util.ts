import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'
import { innerText } from '../../../support/page.ts'
import { retry } from '../../e2e/element-reads.util.ts'

async function readText(browser: Browser, selector: string, timeout: number) {
  await browser.locator(selector).first().waitFor({ timeout })
  return innerText(browser, selector)
}

async function clickThenRead(browser: Browser, link: string, selector: string) {
  await browser.locator(link).first().click({ timeout: 5_000 })
  return readText(browser, selector, 10_000)
}

async function reloadThenRead(browser: Browser, selector: string) {
  await browser.reload()
  return readText(browser, selector, 10_000)
}

/** The old `check()`: runs `read` again, with its clicks and reloads, until it returns `text`. */
const check = (read: () => Promise<string>, text: string) =>
  expect(async () => {
    expect(await read()).toBe(text)
  }).toPass({ timeout: 30_000, intervals: [1000] })

interface Options {
  source: string
  trailingSlash: boolean
}

/** `runRouteInterception()` with its `dynamic` dev shard. */
export function runDynamicRouteInterception({ source, trailingSlash }: Options) {
  test.describe(`parallel-routes-and-interception (trailingSlash: ${trailingSlash})`, () => {
    const fixture = '../../e2e/app-dir/parallel-routes-and-interception'
    const next = createNextApp({
      source,
      setup: {
        files: {
          app: fileRef(`${fixture}/app`),
          'tsconfig.json': fileRef(`${fixture}/tsconfig.json`),
          'next.config.js': `module.exports = {
  trailingSlash: ${trailingSlash},
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/foo', destination: '/en/foo' },
        { source: '/photos', destination: '/en/photos' },
      ],
    }
  },
}
`,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test.describe('route intercepting with dynamic routes', () => {
      test('should render intercepted route', async ({ browser }) => {
        await openPage(
          browser,
          next,
          `/intercepting-routes-dynamic/photos${trailingSlash ? '/' : ''}`
        )

        // Check if navigation to modal route works
        await check(
          () =>
            clickThenRead(
              browser,
              `[href="/intercepting-routes-dynamic/photos/next/123${trailingSlash ? '/' : ''}"]`,
              '#user-intercept-page'
            ),
          'Intercepted Page'
        )

        // Check if url matches even though it was intercepted.
        await check(
          () => browser.url(),
          next.url + '/intercepting-routes-dynamic/photos/next/123' + (trailingSlash ? '/' : '')
        )

        // Trigger a refresh, this should load the normal page, not the modal.
        await check(() => reloadThenRead(browser, '#user-regular-page'), 'Regular Page')

        // Check if the url matches still.
        await check(
          () => browser.url(),
          next.url + '/intercepting-routes-dynamic/photos/next/123' + (trailingSlash ? '/' : '')
        )
      })
    })

    test.describe('route intercepting with prerendered dynamic routes ', () => {
      test('should render intercepted route', async ({ browser }) => {
        await openPage(browser, next, '/intercepting-routes-dynamic-prerendered/photos', {
          recordLogs: true,
        })

        // Check if navigation to modal route works.
        await browser
          .locator(
            `[href="/intercepting-routes-dynamic-prerendered/photos/1${trailingSlash ? '/' : ''}"]`
          )
          .first()
          .click({ timeout: 5_000 })

        // This should load the intercepted page.
        await browser.locator('#photo-intercepted-1').first().waitFor({ timeout: 10_000 })
        await retry(async () => {
          expect(await readText(browser, '#photo-intercepted-1', 10_000)).toBe(
            'Photo INTERCEPTED 1'
          )
        })

        // Check if url matches even though it was intercepted.
        expect(await browser.url()).toBe(
          next.url +
            '/intercepting-routes-dynamic-prerendered/photos/1' +
            (trailingSlash ? '/' : '')
        )

        // There must not be any errors from prefetching the intercepted page.
        expect((await browserLogs(browser)).filter(({ source }) => source === 'error')).toEqual([])

        // Trigger a refresh, this should load the normal page, not the modal.
        await browser.reload()
        expect(await readText(browser, '#photo-page-1', 10_000)).toBe('Photo PAGE 1')

        // Check if the url matches still.
        expect(await browser.url()).toBe(
          next.url +
            '/intercepting-routes-dynamic-prerendered/photos/1' +
            (trailingSlash ? '/' : '')
        )
      })
    })

    test.describe('route intercepting with dynamic optional catch-all routes', () => {
      test('should render intercepted route', async ({ browser }) => {
        await openPage(
          browser,
          next,
          `/intercepting-routes-dynamic-catchall/photos${trailingSlash ? '/' : ''}`
        )

        // Check if navigation to modal route works
        await check(
          () =>
            clickThenRead(
              browser,
              `[href="/intercepting-routes-dynamic-catchall/photos/optional-catchall/123${trailingSlash ? '/' : ''}"]`,
              '#optional-catchall-intercept-page'
            ),
          'Intercepted Page'
        )

        // Check if url matches even though it was intercepted.
        await check(
          () => browser.url(),
          next.url +
            '/intercepting-routes-dynamic-catchall/photos/optional-catchall/123' +
            (trailingSlash ? '/' : '')
        )

        // Trigger a refresh, this should load the normal page, not the modal.
        await check(
          () => reloadThenRead(browser, '#optional-catchall-regular-page'),
          'Regular Page'
        )

        // Check if the url matches still.
        await check(
          () => browser.url(),
          next.url +
            '/intercepting-routes-dynamic-catchall/photos/optional-catchall/123' +
            (trailingSlash ? '/' : '')
        )
      })
    })

    test.describe('route intercepting with dynamic catch-all routes', () => {
      test('should render intercepted route', async ({ browser }) => {
        await openPage(
          browser,
          next,
          `/intercepting-routes-dynamic-catchall/photos${trailingSlash ? '/' : ''}`
        )

        // Check if navigation to modal route works
        await check(
          () =>
            clickThenRead(
              browser,
              `[href="/intercepting-routes-dynamic-catchall/photos/catchall/123${trailingSlash ? '/' : ''}"]`,
              '#catchall-intercept-page'
            ),
          'Intercepted Page'
        )

        // Check if url matches even though it was intercepted.
        await check(
          () => browser.url(),
          next.url +
            '/intercepting-routes-dynamic-catchall/photos/catchall/123' +
            (trailingSlash ? '/' : '')
        )

        // Trigger a refresh, this should load the normal page, not the modal.
        await check(() => reloadThenRead(browser, '#catchall-regular-page'), 'Regular Page')

        // Check if the url matches still.
        await check(
          () => browser.url(),
          next.url +
            '/intercepting-routes-dynamic-catchall/photos/catchall/123' +
            (trailingSlash ? '/' : '')
        )
      })
    })

    test.describe('route intercepting', () => {
      test('should support intercepting local dynamic sibling routes', async ({ browser }) => {
        await openPage(browser, next, `/intercepting-siblings${trailingSlash ? '/' : ''}`)

        await check(
          () =>
            clickThenRead(
              browser,
              `[href="/intercepting-siblings/1${trailingSlash ? '/' : ''}"]`,
              '#intercepted-sibling'
            ),
          '1'
        )
        await check(
          () =>
            clickThenRead(
              browser,
              `[href="/intercepting-siblings/2${trailingSlash ? '/' : ''}"]`,
              '#intercepted-sibling'
            ),
          '2'
        )
        await check(
          () =>
            clickThenRead(
              browser,
              `[href="/intercepting-siblings/3${trailingSlash ? '/' : ''}"]`,
              '#intercepted-sibling'
            ),
          '3'
        )

        await openPage(browser, next, `/intercepting-siblings/1${trailingSlash ? '/' : ''}`)

        await check(() => readText(browser, '#main-slot', 10_000), '1')
      })

      test('should intercept on routes that contain hyphenated/special dynamic params', async ({
        browser,
      }) => {
        await openPage(
          browser,
          next,
          `/interception-route-special-params/some-random-param${trailingSlash ? '/' : ''}`
        )

        await browser
          .locator(
            `[href="/interception-route-special-params/some-random-param/some-page${trailingSlash ? '/' : ''}"]`
          )
          .first()
          .click({ timeout: 5_000 })

        const interceptionText =
          'Hello from [this-is-my-route]/@intercept/some-page. Param: some-random-param'
        const pageText = 'Hello from [this-is-my-route]/some-page. Param: some-random-param'

        await retry(async () => {
          expect(await readText(browser, 'body', 5_000)).toContain(interceptionText)

          expect(await readText(browser, 'body', 5_000)).not.toContain(pageText)
        })

        await browser.reload()

        await retry(async () => {
          expect(await readText(browser, 'body', 5_000)).toContain(pageText)

          expect(await readText(browser, 'body', 5_000)).not.toContain(interceptionText)
        })
      })
    })
  })
}
