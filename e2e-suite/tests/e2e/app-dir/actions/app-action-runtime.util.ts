// The body of test/e2e/app-dir/actions/app-action-runtime.test.ts, for its variants.
// Inlines registerExternalRedirectTest from test/e2e/app-dir/app-action-test-setup.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp, isNextDev, type NextAppOptions } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'
import { expectText, GENERIC_RSC_ERROR, hasElement, text } from './app-action.util.ts'

type Response = Awaited<ReturnType<LivePage['waitForResponse']>>
type Request = ReturnType<Response['request']>

export function registerRuntimeTests(app: NextAppOptions) {
  test.describe('app-dir action handling', () => {
    const next = createNextApp(app)
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should support next/dynamic with ssr: false', async ({ browser }) => {
      await openPage(browser, next, '/dynamic-csr')

      await expectText(browser, 'button', '0')

      await browser.locator('button').first().click()

      await expectText(browser, 'button', '1')
    })

    test('should support next/dynamic with ssr: false (edge)', async ({ browser }) => {
      await openPage(browser, next, '/dynamic-csr/edge')

      await expectText(browser, 'button', '0')

      await browser.locator('button').first().click()

      await expectText(browser, 'button', '1')
    })

    test.each(['node', 'edge'])(
      'should forward action request to a worker that contains the action handler (%s)',
      async (runtime, { browser }) => {
        const cliOutputIndex = (await next.get<string>('cliOutput')).length
        await openPage(browser, next, `/delayed-action/${runtime}`)

        // confirm there's no data yet
        expect(await text(browser, '#delayed-action-result')).toBe('<null>')

        // Trigger the delayed action. This will sleep for a few seconds before dispatching the server action handler
        await browser.locator('#run-action').click()

        // navigate away from the page
        await browser.locator(`[href='/delayed-action/${runtime}/other']`).first().click()

        await browser.locator('#other-page').waitFor({ timeout: 10_000 })

        await expect
          .poll(() => text(browser, '#delayed-action-result'), { timeout: 3_000 })
          .toMatch(
            // matches a Math.random() string
            /0\.\d+/
          )

        // make sure that we still are rendering other-page content
        expect(await hasElement(browser, '#other-page')).toBe(true)

        // make sure we didn't get any errors in the console
        expect((await next.get<string>('cliOutput')).slice(cliOutputIndex)).not.toContain(
          'Failed to find Server Action'
        )
      }
    )

    test.each(['node', 'edge'])(
      'should not error when a forwarded action triggers a redirect (%s)',
      async (runtime, { browser }) => {
        let redirectResponseCode: number | undefined
        await openPage(browser, next, `/delayed-action/${runtime}`, {
          beforePageLoad(page) {
            page.on('response', async (res) => {
              const headers = await res.allHeaders().catch((): Record<string, string> => ({}))
              if (headers['x-action-redirect']) {
                redirectResponseCode = res.status()
              }
            })
          },
        })

        // Trigger the delayed action. This will sleep for a few seconds before dispatching the server action handler
        await browser.locator('#run-action-redirect').click()

        // navigate away from the page
        await browser.locator(`[href='/delayed-action/${runtime}/other']`).first().click()
        await browser.locator('#other-page').waitFor({ timeout: 10_000 })

        // confirm a successful response code on the redirected action
        await expect.poll(() => redirectResponseCode, { timeout: 3_000 }).toBe(200)

        // confirm that the redirect was handled
        await browser.locator('#run-action-redirect').waitFor({ timeout: 10_000 })
      }
    )

    test.describe('Edge SSR', () => {
      test('should handle basic actions correctly', async ({ browser }) => {
        await openPage(browser, next, '/server/edge')

        const cnt = await text(browser, '#count')
        expect(cnt).toBe('0')

        await browser.locator('#inc').click()
        await expectText(browser, '#count', '1')

        await browser.locator('#inc').click()
        await expectText(browser, '#count', '2')
        await browser.locator('#double').click()
        await expectText(browser, '#count', '4')
        await browser.locator('#dec').click()
        await expectText(browser, '#count', '3')
      })

      test('should return error response for hoc auth wrappers in edge runtime', async ({
        browser,
      }) => {
        await openPage(browser, next, '/header/edge')
        await browser.evaluate(`document.cookie = 'edge-auth=0'`)

        await browser.locator('#authed').click()

        await expectText(
          browser,
          'h1',
          isNextDev ? 'Error: Unauthorized request' : GENERIC_RSC_ERROR
        )

        await browser.evaluate(`document.cookie = 'edge-auth=1'`)

        await browser.locator('#authed').click()

        await expectText(browser, 'h1', 'Prefix: HELLO, WORLD')
      })

      test.each(['relative', 'absolute'])(
        `should handle calls to redirect() with a %s URL in a single pass`,
        async (redirectType, { browser }) => {
          const initialPagePath = '/client/redirects'
          const destinationPagePath = '/redirect-target'

          await openPage(browser, next, initialPagePath)

          const requests: Request[] = []
          const responses: Response[] = []

          livePage().on('request', (req) => {
            const url = req.url()

            if (url.includes(initialPagePath) || url.includes(destinationPagePath)) {
              requests.push(req)
            }
          })

          livePage().on('response', (res) => {
            const url = res.url()

            if (url.includes(initialPagePath) || url.includes(destinationPagePath)) {
              responses.push(res)
            }
          })

          await browser.locator(`#redirect-${redirectType}`).click()
          await expect
            .poll(() => browser.url(), { timeout: 3_000 })
            .toBe(`${next.url}${destinationPagePath}`)

          expect(await text(browser, '#redirected', 10_000)).toBe('redirected')

          // This verifies the redirect & server response happens in a single roundtrip,
          // if the redirect resource was static. In development, these responses are always
          // dynamically generated, so we only expect a single request for build/deploy.
          if (!isNextDev) {
            expect(requests).toHaveLength(1)
            expect(responses).toHaveLength(1)
          }

          const request = requests[0]
          const response = responses[0]

          expect(request.url()).toEqual(`${next.url}${initialPagePath}`)
          expect(request.method()).toEqual('POST')
          expect(response.status()).toEqual(200)

          const headers = await response.allHeaders()
          expect(headers['x-action-redirect']).toBeDefined()
          expect(headers.location).toBeUndefined()
          expect(headers['content-type']).toContain('text/x-component')
        }
      )

      test('should handle calls to redirect() with external URLs', async ({ browser }) => {
        const destination = 'https://next-data-api-endpoint.vercel.app/api/random?page'
        await openPage(browser, next, '/client/redirects', {
          async beforePageLoad(page) {
            // Stub only the external document, not the Server Action or the
            // browser's cross-origin navigation.
            await page.route(destination, (route) =>
              route.fulfill({
                contentType: 'text/html',
                body: '<p id="external">External page</p>',
              })
            )
          },
        })

        await browser.locator('#redirect-external').click()

        // The URL changes at commit. Wait for the new document to load before
        // the next test closes this page on the shared browser context.
        expect(await text(browser, '#external')).toBe('External page')
        expect(await browser.url()).toBe(destination)
      })

      test('should allow cookie and header async storages', async ({ browser }) => {
        await openPage(browser, next, '/client/edge')

        const readTestCookie = () =>
          browser.evaluate<string | null>(
            `document.cookie.match(/test-cookie=(\\d+)/)?.[1] ?? null`
          )
        const currentTestCookie = await readTestCookie()

        await browser.locator('#get-headers').click()

        await expect.poll(readTestCookie, { timeout: 3_000 }).not.toBe(currentTestCookie)
      })

      test('should handle unicode search params', async ({ browser }) => {
        await openPage(browser, next, '/server?name=名')

        const cnt = await text(browser, '#count')
        expect(cnt).toBe('0')

        await browser.locator('#inc').click()
        await expectText(browser, '#count', '1')
      })
    })

    test.describe('request body decoding', () => {
      test.each(['node', 'edge'])(
        'should correctly decode multi-byte characters in the request body (%s)',
        async (runtime, { browser }) => {
          await openPage(browser, next, `/decode-req-body/${runtime}`)

          await browser.locator('button').first().click()
          const result = await text(browser, 'p')

          expect(result).toEqual('Server responded with 100000 あ characters and 0 � characters.')
        }
      )
    })
  })
}
