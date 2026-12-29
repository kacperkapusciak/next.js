// Ported from test/e2e/app-dir/logging/fetch-logging.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { registerFetchLoggingTests } from './fetch-logging.util.ts'

const source = 'test/e2e/app-dir/logging/fetch-logging.test.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('app-dir - fetch logging', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({ source })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const outputLength = async () => (await next.get<string>('cliOutput')).length

  if (isNextDev) {
    test('should not log requests for HMR refreshes', async ({ browser }) => {
      await openPage(browser, next, '/fetch-no-store')

      const headline = browser.locator('h1').first()
      await headline.waitFor({ timeout: 10_000 })
      await expect(headline).toHaveText('Hello World!')
      const outputIndex = await outputLength()

      await next.patchFile(
        'app/fetch-no-store/page.js',
        (content) => content!.replace('Hello World!', 'Hello Test!'),
        async () => {
          await expect(async () => {
            expect(await headline.textContent()).toBe('Hello Test!')
            const logs = stripAnsi(next.cliOutput.slice(outputIndex))
            expect(logs).toContain(' GET /fetch-no-store')
            expect(logs).not.toContain(` │ GET `)
            // TODO: remove custom duration in case we increase the default.
          }).toPass({ timeout: 5_000 })
        }
      )
    })
  }

  // TODO: remove when there is a test for isNextDev === false
  test('placeholder to satisfy at least one test when isNextDev is false', async () => {
    expect(true).toBe(true)
  })
})

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('app-dir - logging', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({ source })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('with fetches verbose logging', () => {
    registerFetchLoggingTests({
      next,
      withFetchesLogging: true,
      withFullUrlFetches: true,
    })
  })
})
