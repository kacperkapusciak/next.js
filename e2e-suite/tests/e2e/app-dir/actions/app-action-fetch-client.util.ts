// Ported from test/e2e/app-dir/app-action-client-fetch-tests.ts
import { test, type PageResponse, type WebRequest } from '@e2e-dev/web'
import { expect } from 'e2e'
import { isNextDev, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { text } from './app-action.util.ts'

export function registerClientFetchTests(next: NextApp) {
  test('should handle a fetch action initiated from a static page', async ({ browser }) => {
    await openPage(browser, next, '/client-static')
    await expect(browser.locator('#count')).toHaveText('0', { timeout: 3000 })
    await browser.locator('#increment').click()
    await expect(browser.locator('#count')).toHaveText('1', { timeout: 3000 })
    await browser.locator('#increment').click()
    await expect(browser.locator('#count')).toHaveText('2', { timeout: 3000 })
  })

  test.each(['relative', 'absolute'])(
    'should handle calls to redirect() with a %s URL in a single pass',
    async (redirectType, { browser }) => {
      const initialPagePath = '/client/redirects'
      const destinationPagePath = '/redirect-target'
      const sentinelPath = '/end-of-recording'

      await openPage(browser, next, initialPagePath)

      const requests: WebRequest[] = []
      const responses: PageResponse[] = []
      const isRecorded = (url: string) =>
        url.includes(initialPagePath) || url.includes(destinationPagePath)

      // The predicates record every request and response, and only match
      // the sentinel fetched once the redirect has finished.
      await Promise.all([
        browser.waitForRequest(
          (request) => {
            if (isRecorded(request.url)) requests.push(request)
            return request.url.endsWith(sentinelPath)
          },
          { timeout: 30_000 }
        ),
        browser.waitForResponse(
          (response) => {
            if (isRecorded(response.url)) responses.push(response)
            return response.url.endsWith(sentinelPath)
          },
          { timeout: 30_000 }
        ),
        (async () => {
          await browser.locator(`#redirect-${redirectType}`).click()
          await expect
            .poll(() => browser.url(), { timeout: 3000 })
            .toBe(`${next.url}${destinationPagePath}`)
          await browser.evaluate(async (path) => (await fetch(path)).status, sentinelPath)
        })(),
      ])

      // This verifies the redirect & server response happens in a single roundtrip,
      // if the redirect resource was static. In development, these responses are always
      // dynamically generated, so we only expect a single request for build/deploy.
      if (!isNextDev) {
        expect(requests).toHaveLength(1)
        expect(responses).toHaveLength(1)
      }

      const request = requests[0]
      const response = responses[0]

      expect(request.url).toEqual(`${next.url}${initialPagePath}`)
      expect(request.method).toEqual('POST')
      expect(response.status).toEqual(200)

      const headers = response.headers
      expect(headers['x-action-redirect']).toBeDefined()
      expect(headers.location).toBeUndefined()
      expect(headers['content-type']).toContain('text/x-component')
    }
  )

  test('should handle calls to redirect() with external URLs', async ({ browser }) => {
    const destination = 'https://next-data-api-endpoint.vercel.app/api/random?page'
    // Stub only the external document, not the Server Action or the
    // browser's cross-origin navigation.
    await browser.route(destination, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<p id="external">External page</p>',
      })
    )
    await openPage(browser, next, '/client/redirects')

    await browser.locator('#redirect-external').click()

    await expect(browser.locator('#external')).toHaveText('External page')
    expect(await browser.url()).toBe(destination)
  })

  test('should handle redirects to routes that provide an invalid RSC response', async ({
    browser,
  }) => {
    await openPage(browser, next, '/client')
    // A new document drops the marker, which shows the MPA navigation.
    await browser.evaluate(() => document.documentElement.toggleAttribute('data-before-mpa', true))

    await browser.locator('#redirect-pages').click()

    await expect(async () => {
      expect(await text(browser, 'body')).toContain('Hello from a pages route')
      expect(await browser.url()).toBe(`${next.url}/pages-dir`)
      expect(
        await browser.evaluate(() => !document.documentElement.hasAttribute('data-before-mpa'))
      ).toBe(true)
    }).toPass({ timeout: 10_000 })
  })
}
