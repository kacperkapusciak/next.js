// The body of test/e2e/app-dir/actions/app-action-navigation.test.ts, for its variants.
// Inlines test/e2e/app-dir/app-action-navigation-redirects.util.ts
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage, waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp, isNextDev, type NextAppOptions } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'
import { expectText, hasElement, isNextDeploy, text } from './app-action.util.ts'

type Route = Parameters<Parameters<LivePage['route']>[1]>[0]

export function registerNavigationTests(app: NextAppOptions) {
  test.describe('app-dir action handling', () => {
    const next = createNextApp(app)
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should push new route when redirecting', async ({ browser }) => {
      await openPage(browser, next, '/header')

      await browser.locator('#setCookieAndRedirect').click()
      await expectText(browser, '#redirected', 'redirected')

      // Ensure we can navigate back
      await browser.back()

      await expectText(browser, '#setCookieAndRedirect', 'setCookieAndRedirect')
    })

    test('should replace current route when redirecting with type set to replace', async ({
      browser,
    }) => {
      await openPage(browser, next, '/header')

      let historyLen = await browser.evaluate<number>('window.history.length')
      // chromium's about:blank page is the first item in history
      expect(historyLen).toBe(2)

      await browser.locator('#setCookieAndRedirectReplace').click()
      await expectText(browser, '#redirected', 'redirected')

      // Ensure we cannot navigate back
      historyLen = await browser.evaluate<number>('window.history.length')
      // chromium's about:blank page is the first item in history
      expect(historyLen).toBe(2)
    })

    test('should push new route when permanently redirecting', async ({ browser }) => {
      await openPage(browser, next, '/header')

      await browser.locator('#setCookieAndPermanentRedirect').click()
      await expectText(browser, '#redirected', 'redirected')

      // Ensure we can navigate back
      await browser.back()

      await expectText(browser, '#setCookieAndPermanentRedirect', 'setCookieAndPermanentRedirect')
    })

    test('should replace current route when permanently redirecting with type set to replace', async ({
      browser,
    }) => {
      await openPage(browser, next, '/header')

      let historyLen = await browser.evaluate<number>('window.history.length')
      // chromium's about:blank page is the first item in history
      expect(historyLen).toBe(2)

      await browser.locator('#setCookieAndPermanentRedirectReplace').click()
      await expectText(browser, '#redirected', 'redirected')

      // Ensure we cannot navigate back
      historyLen = await browser.evaluate<number>('window.history.length')
      // chromium's about:blank page is the first item in history
      expect(historyLen).toBe(2)
    })

    test('should not block navigation events while a server action is in flight', async ({
      browser,
    }) => {
      for (const [from, to, destination] of [
        ['client', 'server', '#name'],
        ['server', 'client', '#redirect-pages'],
      ]) {
        // Hold just the action response. The link may already be prefetched,
        // or it may need a real request to compile the destination in dev.
        let holdAction: (route: Route) => void
        const pendingAction = new Promise<Route>((resolve) => {
          holdAction = resolve
        })
        await openPage(browser, next, `/${from}`, {
          async beforePageLoad(page) {
            await page.route(`${next.url}/${from}`, (route) => {
              if (route.request().method() === 'POST') {
                holdAction(route)
              } else {
                return route.continue()
              }
            })
          },
        })

        await browser.locator('#dec').click()
        const action = await pendingAction
        const response = await action.fetch({ maxRedirects: 0 })
        try {
          expect(response.status()).toBe(200)
          await browser.locator(`#navigate-${to}`).click()
          await browser.locator(destination).waitFor({ timeout: 10_000 })
          expect(await browser.url()).toEqual(`${next.url}/${to}`)
        } finally {
          await action.fulfill({ response })
        }
      }
    })

    test('should not block router.back() while a server action is in flight', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')

      // click /client link to add a history entry
      await browser.locator("[href='/client']").first().click()
      await browser.locator('#slow-inc').click()

      await browser.back()

      // intentionally bailing after 2s so we don't retry to the point where the async function resolves
      await expect
        .poll(() => browser.url(), { timeout: 2_000, intervals: [1_000] })
        .toEqual(`${next.url}/`)
    })

    test('should only submit action once when resubmitting an action after navigation', async ({
      browser,
    }) => {
      let requestCount = 0

      await openPage(browser, next, '/server', {
        beforePageLoad(page) {
          page.on('request', (request) => {
            const url = new URL(request.url())
            // Only count POST requests to /server (form submissions)
            if (url.pathname === '/server' && request.method() === 'POST') {
              requestCount++
            }
          })
        },
      })

      async function submitForm() {
        await browser.locator('#name').pressSequentially('foo')
        await browser.locator('#submit').click()
        await expect.poll(() => browser.url(), { timeout: 3_000 }).toContain('/header')
      }

      await submitForm()

      await browser.locator('#navigate-server').click()
      await expect.poll(() => browser.url(), { timeout: 3_000 }).toContain('/server')
      await waitForIdleNetwork()

      requestCount = 0

      await submitForm()

      expect(requestCount).toBe(1)
    })

    test('should handle actions executed in quick succession', async ({ browser }) => {
      let requestCount = 0
      await openPage(browser, next, '/use-transition', {
        beforePageLoad(page) {
          page.on('request', (request) => {
            const url = new URL(request.url())
            if (url.pathname === '/use-transition') {
              requestCount++
            }
          })
        },
      })

      expect(await text(browser, 'h1')).toBe('Transition is: idle')

      // The initial page request shouldn't count towards the request count.
      requestCount = 0

      const button = browser.locator('#action-button')

      // fire off 6 successive requests by clicking the button 6 times
      for (let i = 0; i < 6; i++) {
        await button.click()

        // add a little bit of delay to simulate user behavior & give
        // the requests a moment to start running
        await setTimeout(500)
      }

      expect(await text(browser, 'h1')).toBe('Transition is: pending')

      // each action takes 1 second,
      // so we override the default retry interval to 1 second
      // and duration to 6 seconds to allow for all actions to complete
      await expect(async () => {
        expect(await text(browser, 'h1')).toBe('Transition is: idle')
        expect(requestCount).toBe(6)
      }).toPass({ timeout: 6_000, intervals: [1_000] })
    })

    test('should reset the form state when the action redirects to a page that contains the same form', async ({
      browser,
    }) => {
      await openPage(browser, next, '/redirect')
      const input = browser.locator('input[name="name"]')
      const submit = browser.locator('button').first()

      expect(await hasElement(browser, '#error')).toBe(false)

      await input.fill('foo')
      await submit.click()

      // The server action will fail validation and will return error state
      // verify that the error state is displayed
      await expect(async () => {
        expect(await hasElement(browser, '#error')).toBe(true)
        expect(await text(browser, '#error')).toBe("Only 'justputit' is accepted.")
      }).toPass({ timeout: 3_000 })

      // The server action won't return an error state, it will just call redirect to itself
      // Validate that the form state is reset
      await input.fill('justputit')
      await submit.click()

      await expect.poll(() => hasElement(browser, '#error'), { timeout: 3_000 }).toBe(false)
    })

    test('should invalidate the client router cache if the redirect action triggers a revalidation', async ({
      browser,
    }) => {
      await openPage(browser, next, '/redirect')
      const input = browser.locator('input[name="name"]')
      const revalidateCheckbox = browser.locator('input[name="revalidate"]')
      const submit = browser.locator('button').first()
      const initialRandom = await text(browser, '#random-number')
      expect(initialRandom).toMatch(/\d+/)

      expect(await hasElement(browser, '#error')).toBe(false)

      await input.fill('justputit')
      await revalidateCheckbox.check()
      await submit.click()

      await expect.poll(() => hasElement(browser, '#error'), { timeout: 3_000 }).toBe(false)

      // go back to the page that was revalidated
      await browser.locator('[href="/redirect"]').first().click()

      await browser.locator('#main-page').waitFor({ timeout: 10_000 })

      const newRandom = await text(browser, '#random-number')
      expect(newRandom).not.toBe(initialRandom)
    })

    // TODO(client-segment-cache): re-enable when this optimization is added back
    test.skip('should reset the form state when the action redirects to itself', async ({
      browser,
    }) => {
      await openPage(browser, next, '/self-redirect')
      const requests: unknown[] = []
      livePage().on('request', async (req) => {
        const url = new URL(req.url())

        if (url.pathname === '/self-redirect') {
          const headers = await req.allHeaders()
          if (headers['rsc']) {
            requests.push(req)
          }
        }
      })

      const input = browser.locator('input[name="name"]')
      const submit = browser.locator('button').first()

      expect(await hasElement(browser, '#error')).toBe(false)

      await input.fill('foo')
      await submit.click()

      // The server action will fail validation and will return error state
      // verify that the error state is displayed
      await expect(async () => {
        expect(await hasElement(browser, '#error')).toBe(true)
        expect(await text(browser, '#error')).toBe("Only 'justputit' is accepted.")
      }).toPass({ timeout: 3_000 })

      // The server action won't return an error state, it will just call redirect to itself
      // Validate that the form state is reset
      await input.fill('justputit')
      await submit.click()

      await expect.poll(() => hasElement(browser, '#error'), { timeout: 3_000 }).toBe(false)

      // This verifies the redirect & server response happens in a single roundtrip,
      // if the redirect resource was static. In development, these responses are always
      // dynamically generated, so we only expect a single request for build/deploy.
      if (!isNextDev) {
        expect(requests.length).toBe(0)
      }
    })

    test('should work with interception routes', async ({ browser }) => {
      await openPage(browser, next, '/interception-routes')

      await expectText(browser, '#children-data', { contains: 'Open modal' })

      await browser.locator("[href='/interception-routes/test']").first().click()

      await expect(async () => {
        // verify the URL is correct
        expect(await browser.url()).toContain('interception-routes/test')
        // the intercepted text should appear
        expect(await text(browser, '#modal-data')).toContain('in "modal"')
      }).toPass({ timeout: 10_000 })

      // Submit the action
      await browser.locator('#submit-intercept-action').click()
      expect(await text(browser, '#submit-intercept-action-response', 10_000)).toBe(
        'Action Submitted (Intercepted)'
      )

      await browser.reload()

      // the modal text should be gone
      expect(await hasElement(browser, '#modal-data')).toBe(false)

      // The page text should show
      await expectText(browser, '#children-data', { contains: 'in "page"' })

      // Submit the action
      await browser.locator('#submit-page-action').click()

      expect(await text(browser, '#submit-page-action-response', 10_000)).toBe(
        'Action Submitted (Page)'
      )
    })

    if (!isNextDev) {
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
    }
  })
}
