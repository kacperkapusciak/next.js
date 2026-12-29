// Ported from test/e2e/app-dir/app-action-navigation-redirects.util.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../support/live-page.ts'
import { createNextApp, fileRef, type NextAppOptions } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { isNextDeploy, text } from '../../e2e/app-dir/actions/app-action.util.ts'

/** `setupAppActionTest()` in test/e2e/app-dir/app-action-test-setup.ts. */
const actions = '../../e2e/app-dir/actions'
const appActionSetup = (hostEnv: NextAppOptions['hostEnv']) => ({
  files: fileRef(actions),
  overrideFiles: hostEnv?.TEST_NODE_MIDDLEWARE
    ? { 'middleware.js': fileRef(`${actions}/middleware-node.js`) }
    : {},
  dependencies: {
    nanoid: '4.0.1',
    'server-only': 'latest',
  },
})

export function registerAppActionNavigationRedirects({
  source,
  hostEnv,
}: Pick<NextAppOptions, 'source' | 'hostEnv'>) {
  test.describe('app-dir action handling', () => {
    const next = createNextApp({ source, hostEnv, setup: appActionSetup(hostEnv) })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test.describe('redirects', () => {
      test('redirects properly when route handler uses `redirect`', async ({ browser }) => {
        const postRequests: string[] = []
        const responseCodes: number[] = []

        await openPage(browser, next, '/redirects', {
          beforePageLoad(page) {
            page.on('request', (request) => {
              const url = new URL(request.url())
              if (request.method() === 'POST') {
                postRequests.push(url.pathname)
              }
            })

            page.on('response', (response) => {
              const url = new URL(response.url())
              const status = response.status()

              if (postRequests.includes(`${url.pathname}${url.search}`)) {
                responseCodes.push(status)
              }
            })
          },
        })
        await browser.locator('#submit-api-redirect').click()
        // await check(() => browser.url(), /success=true/)
        await expect.poll(() => browser.url(), { timeout: 3_000 }).toContain('success=true')

        // verify that the POST request was only made to the route handler
        expect(postRequests).toEqual(['/redirects/api-redirect'])
        expect(responseCodes).toEqual([303])
      })

      test('redirects properly when route handler uses `permanentRedirect`', async ({
        browser,
      }) => {
        const postRequests: string[] = []
        const responseCodes: number[] = []

        await openPage(browser, next, '/redirects', {
          beforePageLoad(page) {
            page.on('request', (request) => {
              const url = new URL(request.url())
              if (request.method() === 'POST') {
                postRequests.push(url.pathname)
              }
            })

            page.on('response', (response) => {
              const url = new URL(response.url())
              const status = response.status()

              if (postRequests.includes(`${url.pathname}${url.search}`)) {
                responseCodes.push(status)
              }
            })
          },
        })

        await browser.locator('#submit-api-redirect-permanent').click()
        await expect.poll(() => browser.url(), { timeout: 3_000 }).toContain('success=true')
        // verify that the POST request was only made to the route handler
        expect(postRequests).toEqual(['/redirects/api-redirect-permanent'])
        expect(responseCodes).toEqual([303])
      })

      test('displays searchParams correctly when redirecting with SearchParams', async ({
        browser,
      }) => {
        await openPage(browser, next, '/redirects/action-redirect')
        await browser.reload()
        expect(await text(browser, 'h2')).toBe('baz=')

        // redirect with search params
        await browser.locator('#redirect-with-search-params').click()

        await expect
          .poll(() => browser.url(), { timeout: 3_000 })
          .toMatch(/\/redirects\/action-redirect\/redirect-target\?baz=1/)

        // verify that the search params was set correctly
        expect(await text(browser, 'h2')).toBe('baz=1')
      })

      test('merges cookies correctly when redirecting', async ({ browser }) => {
        await openPage(browser, next, '/redirects/action-redirect')

        // set foo and bar to be both 1, and verify
        await browser.evaluate(
          `(document.cookie = 'bar=1; Path=/', document.cookie = 'foo=1; Path=/')`
        )
        await browser.reload()
        expect(await text(browser, 'h1')).toBe('foo=1; bar=1')

        // delete foo and set bar to 2, redirect
        await browser.locator('#redirect-with-cookie-mutation').click()

        await expect
          .poll(() => browser.url(), { timeout: 3_000 })
          .toMatch(/\/redirects\/action-redirect\/redirect-target/)

        // verify that the cookies were merged correctly
        expect(await text(browser, 'h1')).toBe('foo=; bar=2')
      })

      test('should not forward next-action header to a redirected RSC request', async ({
        browser,
      }) => {
        await openPage(browser, next, '/redirects/action-redirect')

        await browser.locator('#redirect-with-search-params').click()
        await expect
          .poll(() => browser.url(), { timeout: 3_000 })
          .toMatch(/\/redirects\/action-redirect\/redirect-target\?baz=1/)
        // verify that the search params was set correctly
        expect(await text(browser, 'h2')).toBe('baz=1')

        // we should not have the next-action header in the redirected request
        expect(await next.get<string>('cliOutput')).not.toContain(
          'Action header should not be present'
        )
      })

      test.each(['307', '308'])(
        `redirects properly when route handler redirects with a %s status code`,
        async (statusCode, { browser }) => {
          const postRequests: string[] = []
          const responseCodes: number[] = []

          await openPage(browser, next, '/redirects', {
            beforePageLoad(page) {
              page.on('request', (request) => {
                const url = new URL(request.url())
                if (request.method() === 'POST') {
                  postRequests.push(`${url.pathname}${url.search}`)
                }
              })

              page.on('response', (response) => {
                const url = new URL(response.url())
                const status = response.status()

                if (postRequests.includes(`${url.pathname}${url.search}`)) {
                  responseCodes.push(status)
                }
              })
            },
          })

          await browser.locator(`#submit-api-redirect-${statusCode}`).click()
          await expect.poll(() => browser.url(), { timeout: 3_000 }).toContain('success=true')
          await browser.locator('#redirect-page').waitFor({ timeout: 5_000 })

          // since a 307/308 status code follows the redirect, the POST request should be made to both the route handler and the redirect target
          expect(postRequests).toEqual([
            `/redirects/api-redirect-${statusCode}`,
            `/redirects?success=true`,
          ])

          expect(responseCodes).toEqual([Number(statusCode), 200])
        }
      )
    })

    test.describe('action discarding', () => {
      // TODO: Investigate flaky behavior when deployed
      if (!isNextDeploy) {
        test('should not trigger a refresh for a server action that gets discarded due to a navigation (without revalidation)', async ({
          browser,
        }) => {
          let resolveActionResponse!: () => void
          const actionResponsePromise = new Promise<void>((resolve) => {
            resolveActionResponse = resolve
          })
          await openPage(browser, next, '/action-discarding', {
            beforePageLoad(page) {
              page.on('response', (res) => {
                if (
                  res.request().method() === 'POST' &&
                  new URL(res.url()).pathname === '/action-discarding'
                ) {
                  resolveActionResponse()
                }
              })
            },
          })
          await waitForIdleNetwork()
          const initialRandomNumber = await text(browser, '#cached-random')

          await browser.locator('#slow-action').click()

          // navigate to destination
          await browser.locator('#navigate-destination').click()

          // wait for the 2s action response to finish and network to settle
          await actionResponsePromise
          await waitForIdleNetwork()

          await expect
            .poll(() => text(browser, '#cached-random'), { timeout: 3_000 })
            .toBe(initialRandomNumber)
        })
      }

      test('should trigger a refresh for a server action that gets discarded due to a navigation (with revalidation)', async ({
        browser,
      }) => {
        await openPage(browser, next, '/action-discarding')
        await waitForIdleNetwork()
        const initialRandomNumber = await text(browser, '#cached-random')

        await browser.locator('#slow-action-revalidate').click()

        // navigate to destination
        await browser.locator('#navigate-destination').click()

        await expect
          .poll(() => text(browser, '#cached-random'), { timeout: 10_000 })
          .not.toBe(initialRandomNumber)
      })
    })
  })
}
