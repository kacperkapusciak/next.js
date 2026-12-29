// Ported from test/e2e/app-dir/errors/index.test.ts
import { test } from '@e2e-dev/web'
import stripAnsi from 'strip-ansi'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox } from '../../../../support/overlay.ts'
import { innerText } from '../../../../support/page.ts'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

test.describe('app-dir - errors', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/errors/index.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('error component', () => {
    test('should trigger error component when an error happens during rendering', async ({
      browser,
    }) => {
      const pageErrors: unknown[] = []
      await openPage(browser, next, '/client-component', {
        beforePageLoad: (page) => {
          page.on('pageerror', (error: unknown) => {
            pageErrors.push(error)
          })
        },
      })
      await browser.locator('#error-trigger-button').first().click()

      if (isNextDev) {
        // TODO: investigate desired behavior here as it is currently
        // minimized by default
        // await overlay(browser).waitForRedbox()
        // expect(await overlay(browser).getRedboxHeader()).toMatch(/this is a test/)
      } else {
        await browser.locator('#error-boundary-message').first().waitFor({ timeout: 10_000 })
        await expect(browser.locator('#error-boundary-message').first()).toHaveText(
          'An error occurred: this is a test'
        )
      }

      // Handled by custom error boundary.
      expect(pageErrors).toEqual([])
    })

    test('should trigger error component when undefined is thrown from a client component in the browser', async ({
      browser,
    }) => {
      const pageErrors: unknown[] = []
      await openPage(browser, next, '/client-component/throw-undefined', {
        beforePageLoad: (page) => {
          page.on('pageerror', (error: unknown) => {
            pageErrors.push(error)
          })
        },
      })
      await browser.locator('#error-trigger-button').first().click()

      await browser.locator('#error-boundary-message').first().waitFor({ timeout: 10_000 })
      await expect(browser.locator('#error-boundary-message').first()).toHaveText(
        'An error occurred: undefined'
      )

      // Handled by custom error boundary.
      expect(pageErrors).toEqual([])
    })

    test('should trigger error component when null is thrown from a client component in the browser', async ({
      browser,
    }) => {
      const pageErrors: unknown[] = []
      await openPage(browser, next, '/client-component/throw-null', {
        beforePageLoad: (page) => {
          page.on('pageerror', (error: unknown) => {
            pageErrors.push(error)
          })
        },
      })
      await browser.locator('#error-trigger-button').first().click()

      await browser.locator('#error-boundary-message').first().waitFor({ timeout: 10_000 })
      await expect(browser.locator('#error-boundary-message').first()).toHaveText(
        'An error occurred: null'
      )

      // Handled by custom error boundary.
      expect(pageErrors).toEqual([])
    })

    test('should trigger error component when an error happens during server components rendering', async ({
      browser,
    }) => {
      const pageErrors: unknown[] = []
      await openPage(browser, next, '/server-component', {
        beforePageLoad: (page) => {
          page.on('pageerror', (error: unknown) => {
            pageErrors.push(error)
          })
        },
      })

      await browser.locator('#error-boundary-message').first().waitFor({ timeout: 10_000 })
      await expect(browser.locator('#error-boundary-message').first()).toHaveText(
        isNextDev
          ? 'this is a test'
          : 'Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'
      )
      expect(
        await browser.locator('#error-boundary-digest').first().textContent()
        // Digest of the error message should be stable.
      ).not.toBe('')

      if (isNextDev) {
        // TODO-APP: ensure error overlay is shown for errors that happened before/during hydration
        // await overlay(browser).waitForRedbox()
        // expect(await overlay(browser).getRedboxHeader()).toMatch(/this is a test/)
      }

      // Handled by custom error boundary.
      expect(pageErrors).toEqual([])
    })

    test('should preserve custom digests', async ({ browser }) => {
      await openPage(browser, next, '/server-component/custom-digest')

      await browser.locator('#error-boundary-message').first().waitFor({ timeout: 10_000 })
      await expect(browser.locator('#error-boundary-message').first()).toHaveText(
        isNextDev
          ? 'this is a test'
          : 'Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'
      )
      await browser.locator('#error-boundary-digest').first().waitFor({ timeout: 10_000 })
      await expect(browser.locator('#error-boundary-digest').first()).toHaveText('custom')
      expect(stripAnsi(await next.get<string>('cliOutput'))).toEqual(
        expect.stringMatching(
          isNextDev
            ? /Error: this is a test.*digest: 'custom'/s
            : /Error: this is a test.*digest: 'custom'/s
        )
      )
    })

    test('should trigger error component when undefined is thrown during server components rendering', async ({
      browser,
    }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/server-component/throw-undefined')

      // Non-error values thrown during rendering get wrapped in an Error when transported over RSC,
      // so we expect an error object with a digest.
      await browser.locator('#error-boundary-message').first().waitFor({ timeout: 10_000 })
      await expect(browser.locator('#error-boundary-message').first()).toHaveText(
        isNextDev
          ? 'An error occurred: Error: undefined'
          : 'An error occurred: Error: Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'
      )
      expect(
        await browser.locator('#error-boundary-digest').first().textContent()
        // Digest of the error message should be stable.
      ).not.toBe('')
      const cleanCliOutput = stripAnsi(
        (await next.get<string>('cliOutput')).slice(outputIndex)
      ).replaceAll(/digest: '\d+'/g, "digest: '<digest>'")
      if (isNextDev) {
        expect(cleanCliOutput).toEqual(
          expect.stringMatching(/Error: An undefined error was thrown.*digest: '<digest>'/s)
        )
      } else {
        expect(cleanCliOutput).toContain('⨯ Error: undefined')
        // No runtime sourcemapping so the stack is just a bunch of library internals
        expect(cleanCliOutput).toContain("digest: '<digest>'")
        expect(cleanCliOutput).not.toContain('ignore-listed frames')
      }
    })

    test('should trigger error component when null is thrown during server components rendering', async ({
      browser,
    }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/server-component/throw-null')

      // Non-error values thrown during rendering get wrapped in an Error when transported over RSC,
      // so we expect an error object with a digest.

      await browser.locator('#error-boundary-message').first().waitFor({ timeout: 10_000 })
      await expect(browser.locator('#error-boundary-message').first()).toHaveText(
        isNextDev
          ? 'An error occurred: Error: null'
          : 'An error occurred: Error: Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'
      )
      expect(
        await browser.locator('#error-boundary-digest').first().textContent()
        // Digest of the error message should be stable.
      ).not.toBe('')
      const cleanCliOutput = stripAnsi(
        (await next.get<string>('cliOutput')).slice(outputIndex)
      ).replaceAll(/digest: '\d+'/g, "digest: '<digest>'")
      if (isNextDev) {
        expect(cleanCliOutput).toEqual(
          expect.stringMatching(/Error: A null error was thrown.*digest: '<digest>'/s)
        )
      } else {
        expect(cleanCliOutput).toContain('⨯ Error: null')
        // No runtime sourcemapping so the stack is just a bunch of library internals
        expect(cleanCliOutput).toContain("digest: '<digest>'")
        expect(cleanCliOutput).not.toContain('ignore-listed frames')
      }
    })

    test('should trigger error component when a string is thrown during server components rendering', async ({
      browser,
    }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/server-component/throw-string')

      await browser.locator('#error-boundary-message').first().waitFor({ timeout: 10_000 })
      await expect(browser.locator('#error-boundary-message').first()).toHaveText(
        isNextDev
          ? 'this is a test'
          : 'Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'
      )
      expect(
        await browser.locator('#error-boundary-digest').first().textContent()
        // Digest of the error message should be stable.
      ).not.toBe('')
      const cleanCliOutput = stripAnsi(
        (await next.get<string>('cliOutput')).slice(outputIndex)
      ).replaceAll(/digest: '\d+'/g, "digest: '<digest>'")
      if (isNextDev) {
        expect(cleanCliOutput).toEqual(
          expect.stringMatching(/Error: this is a test.*digest: '<digest>'/s)
        )
      } else {
        expect(cleanCliOutput).toContain('⨯ Error: this is a test')
        // No runtime sourcemapping so the stack is just a bunch of library internals
        expect(cleanCliOutput).toContain("digest: '<digest>'")
        expect(cleanCliOutput).not.toContain('ignore-listed frames')
      }
    })

    test('should use default error boundary for prod and overlay for dev when no error component specified', async ({
      browser,
    }) => {
      const pageErrors: unknown[] = []
      await openPage(browser, next, '/global-error-boundary/client', {
        beforePageLoad: (page) => {
          page.on('pageerror', (error: unknown) => {
            pageErrors.push(error)
          })
        },
      })
      await browser.locator('#error-trigger-button').first().click()

      if (isNextDev) {
        await expectRedbox(
          browser,
          `
         {
           "description": "this is a test",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "app/global-error-boundary/client/page.js (8:11) @ Page
         >  8 |     throw new Error('this is a test')
              |           ^",
           "stack": [
             "Page app/global-error-boundary/client/page.js (8:11)",
           ],
         }
        `
        )
      } else {
        await expect(browser.locator('h1').first()).toHaveText('This page couldn\u2019t load')
      }

      expect(pageErrors).toEqual([
        expect.objectContaining({
          message: 'this is a test',
        }),
      ])
    })

    test('should display error digest for error in server component with default error boundary', async ({
      browser,
    }) => {
      const pageErrors: unknown[] = []
      await openPage(browser, next, '/global-error-boundary/server', {
        beforePageLoad: (page) => {
          page.on('pageerror', (error: unknown) => {
            pageErrors.push(error)
          })
        },
      })

      if (isNextDev) {
        await expectRedbox(
          browser,
          `
          {
            "description": "custom server error",
            "environmentLabel": "Server",
            "label": "Runtime Error",
            "source": "app/global-error-boundary/server/page.js (2:9) @ Page
          > 2 |   throw Error('custom server error')
              |         ^",
            "stack": [
              "Page app/global-error-boundary/server/page.js (2:9)",
            ],
          }
        `
        )
      } else {
        await expect(browser.locator('h1').first()).toHaveText('This page couldn\u2019t load')
        // Check digest is displayed
        const bodyText = await innerText(browser, 'body')
        expect(bodyText).toMatch(/ERROR \w+/)
      }

      expect(pageErrors).toEqual([
        expect.objectContaining({
          message: isNextDev
            ? 'custom server error'
            : 'Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.',
        }),
      ])
    })

    // production tests
    if (isNextStart) {
      test('should allow resetting error boundary', async ({ browser }) => {
        await openPage(browser, next, '/client-component')

        // Try triggering and resetting a few times in a row
        for (let i = 0; i < 5; i++) {
          await browser.locator('#error-trigger-button').first().click()
          await browser.locator('#error-boundary-message').first().waitFor({ timeout: 10_000 })

          await expect(browser.locator('#error-boundary-message').first()).toHaveText(
            'An error occurred: this is a test'
          )

          await browser.locator('#reset').first().click()
          await browser.locator('#error-trigger-button').first().waitFor({ timeout: 10_000 })

          await expect(browser.locator('#error-trigger-button').first()).toHaveText(
            'Trigger Error!'
          )
        }
      })

      test('should hydrate empty shell to handle server-side rendering errors', async ({
        browser,
      }) => {
        const pageErrors: unknown[] = []
        await openPage(browser, next, '/ssr-error-client-component', {
          beforePageLoad: (page) => {
            page.on('pageerror', (error: unknown) => {
              pageErrors.push(error)
            })
          },
        })
        expect(pageErrors).toEqual([expect.objectContaining({ message: 'Error during SSR' })])
      })

      test('should log the original RSC error trace in production', async ({ browser }) => {
        const logIndex = (await next.get<string>('cliOutput')).length
        await openPage(browser, next, '/server-component')
        const digest = await browser.locator('#error-boundary-digest').first().textContent()
        const output = stripAnsi((await next.get<string>('cliOutput')).slice(logIndex))

        // Log the original rsc error trace
        expect(output).toContain('Error: this is a test')
        // Does not include the react renderer error for server actions
        expect(output).not.toContain('Error: An error occurred in the Server Components render')

        expect(output).toContain(`digest: '${digest}'`)
      })

      test('should log the original Server Actions error trace in production', async ({
        browser,
      }) => {
        const logIndex = (await next.get<string>('cliOutput')).length
        await openPage(browser, next, '/server-actions')
        // trigger server action
        await browser.locator('#button').first().click()
        // wait for response
        let digest: string | null = null
        await browser.locator('#digest').first().waitFor({ timeout: 10_000 })
        await expect(async () => {
          digest = await browser.locator('#digest').first().textContent()
          expect(digest).toMatch(/\d+/)
        }).toPass({ timeout: 3_000 })

        const output = stripAnsi((await next.get<string>('cliOutput')).slice(logIndex))
        // Log the original rsc error trace
        expect(output).toContain('Error: server action test error')
        // Does not include the react renderer error for server actions
        expect(output).not.toContain('Error: An error occurred in the Server Components render')
        expect(output).toContain(`digest: '${digest}'`)
      })
    }

    test.describe('retry', () => {
      test.afterEach(async () => {
        // Always restore __nextTestRecover so it doesn't leak between tests
        await fetch(next.url + '/server-component/recover/set-recover?enabled=false')
      })

      test('should recover Server Component error after retry', async ({ browser }) => {
        await openPage(browser, next, '/server-component/recover')

        await expect(browser.locator('#error-boundary-message').first()).toHaveText(
          isNextDev
            ? 'this is a test'
            : 'Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'
        )

        // Enable recovery via globalThis.__nextTestRecover
        await fetch(next.url + '/server-component/recover/set-recover')

        await browser.locator('#retry').first().click()
        await browser.locator('#recover').first().waitFor({ timeout: 10_000 })

        await expect(browser.locator('#recover').first()).toHaveText('Recovered')
      })

      test('should recover Client Component error after retry', async ({ browser }) => {
        await openPage(browser, next, '/client-component')

        // Try triggering and retrying a few times in a row
        for (let i = 0; i < 5; i++) {
          await browser.locator('#error-trigger-button').first().click()
          await browser.locator('#error-boundary-message').first().waitFor({ timeout: 10_000 })

          await expect(browser.locator('#error-boundary-message').first()).toHaveText(
            'An error occurred: this is a test'
          )

          await browser.locator('#retry').first().click()
          await browser.locator('#error-trigger-button').first().waitFor({ timeout: 10_000 })

          await expect(browser.locator('#error-trigger-button').first()).toHaveText(
            'Trigger Error!'
          )
        }
      })
    })
  })
})
