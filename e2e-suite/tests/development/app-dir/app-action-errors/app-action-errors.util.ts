// Ported from test/e2e/app-dir/app-action-error-tests.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import {
  createNextApp,
  fileRef,
  isNextDev,
  type NextAppOptions,
} from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import {
  GENERIC_RSC_ERROR,
  isNextDeploy,
  text,
} from '../../../e2e/app-dir/actions/app-action.util.ts'

/** `setupAppActionTest()` in test/e2e/app-dir/app-action-test-setup.ts. */
const actions = '../../../e2e/app-dir/actions'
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

export function registerAppActionErrors({
  source,
  hostEnv,
}: Pick<NextAppOptions, 'source' | 'hostEnv'>) {
  test.describe('app-dir action handling', () => {
    const next = createNextApp({ source, hostEnv, setup: appActionSetup(hostEnv) })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should report errors with bad inputs correctly', async ({ browser }) => {
      await openPage(browser, next, '/error-handling', {
        pushErrorAsConsoleLog: true,
      })

      await browser.locator('#submit').click()

      await expect
        .poll(() => browserLogs(browser), { timeout: 3_000 })
        .toMatchObject(
          expect.arrayContaining([
            expect.objectContaining({
              message: expect.stringContaining(
                isNextDev
                  ? 'Cannot access value on the server.'
                  : GENERIC_RSC_ERROR.replace(/^Error: /, '')
              ),
            }),
          ])
        )
    })

    test('should propagate errors from a `text/plain` response to an error boundary', async ({
      browser,
    }) => {
      const customErrorText = 'Custom error!'
      await openPage(browser, next, '/error-handling', {
        beforePageLoad(page) {
          page.route('**/error-handling', async (route) => {
            const requestHeaders = await route.request().allHeaders()
            if (requestHeaders['next-action']) {
              await route.fulfill({
                status: 500,
                contentType: 'text/plain',
                body: customErrorText,
              })
            } else {
              await route.continue()
            }
          })
        },
      })

      await browser.locator('#submit-transition').click()
      const error = await text(browser, '#error-text', 10_000)
      expect(error).toBe(customErrorText)
    })

    test('should trigger an error boundary for action responses with an invalid content-type', async ({
      browser,
    }) => {
      const customErrorText = 'Custom error!'
      await openPage(browser, next, '/error-handling', {
        beforePageLoad(page) {
          page.route('**/error-handling', async (route) => {
            const requestHeaders = await route.request().allHeaders()
            if (requestHeaders['next-action']) {
              await route.fulfill({
                status: 500,
                contentType: 'application/json',
                body: JSON.stringify({ error: customErrorText }),
              })
            } else {
              await route.continue()
            }
          })
        },
      })

      await browser.locator('#submit-transition').click()
      const error = await text(browser, '#error-text', 10_000)
      expect(error).toBe('An unexpected response was received from the server.')
    })

    test('should error if server action arguments list is too long', async ({ browser }) => {
      await openPage(browser, next, '/too-many-args')
      const cliOutputIndex = (await next.get<string>('cliOutput')).length
      await browser.locator('#submit').click()
      const expectedError =
        'Error: Server Action arguments list is too long (1001). Maximum allowed is 1000.'

      const error = await text(browser, '#error-text', 10_000)
      if (isNextDev) {
        expect(error).toBe(expectedError)
      } else {
        expect(error).toBe(GENERIC_RSC_ERROR)
      }

      if (!isNextDeploy) {
        const cliOutput = (await next.get<string>('cliOutput')).slice(cliOutputIndex)
        expect(cliOutput).toContain(expectedError)
        expect(cliOutput).not.toContain('Action was called')
      }
    })

    test('should not log errors for non-action form POSTs', async ({ browser }) => {
      const logs: string[] = []
      const onLog = (log: string) => {
        logs.push(log)
      }
      await next.call('on', 'stdout', onLog)
      await next.call('on', 'stderr', onLog)

      await openPage(browser, next, '/non-action-form')
      await browser.locator('button').first().click({ timeout: 5_000 })

      await expect.poll(() => browser.url(), { timeout: 3_000 }).toBe(`${next.url}/`)

      // we don't have access to runtime logs on deploy
      if (!isNextDeploy) {
        await expect
          .poll(() => logs.some((log) => log.includes('Failed to find Server Action "null"')), {
            timeout: 3_000,
          })
          .toBe(false)
      }
    })

    test('should be possible to catch network errors', async ({ browser }) => {
      await openPage(browser, next, '/catching-error', {
        recordLogs: true,
        async beforePageLoad(page) {
          await page.route('**/catching-error', (route) => {
            if (route.request().method() !== 'POST') {
              return route.fallback()
            }

            return route.abort('internetdisconnected')
          })
        },
      })

      await browser.locator('#good-action').click({ timeout: 5_000 })

      // verify that the app didn't crash after the error was thrown
      expect(await text(browser, '#submitted-msg')).toBe('Submitted!')

      // Verify that the catch log was printed
      const logs = await browserLogs(browser)
      expect(logs.some((log) => log.message === 'error caught in user code')).toBe(true)
    })

    test('should be possible to catch regular errors', async ({ browser }) => {
      await openPage(browser, next, '/catching-error', { recordLogs: true })

      await browser.locator('#bad-action').click({ timeout: 5_000 })

      // verify that the app didn't crash after the error was thrown
      expect(await text(browser, '#submitted-msg')).toBe('Submitted!')

      // Verify that the catch log was printed
      const logs = await browserLogs(browser)
      expect(logs.some((log) => log.message === 'error caught in user code')).toBe(true)
    })
  })
}
