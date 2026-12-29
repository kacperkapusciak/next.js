// Ported from test/e2e/on-request-error/server-action-error/server-action-error.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { retry } from '../../element-reads.util.ts'
import { getOutputLogJson } from '../output-log.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('on-request-error - server-action-error', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/on-request-error/server-action-error/server-action-error.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const outputLogPath = 'output-log.json'

  async function validateErrorRecord({ errorMessage, url }: { errorMessage: string; url: string }) {
    // Assert the instrumentation is called
    await retry(async () => {
      const recordLogLines = (await next.get<string>('cliOutput'))
        .split('\n')
        .filter((log) => log.includes('[instrumentation] write-log'))

      expect(recordLogLines).toEqual(
        expect.arrayContaining([expect.stringContaining(errorMessage)])
      )
      // TODO: remove custom duration in case we increase the default.
    }, 5000)

    const json = await getOutputLogJson(next, outputLogPath)
    const record = json[errorMessage]

    // Assert error is recorded in the output log
    expect(record).toMatchObject({
      payload: {
        message: errorMessage,
        request: {
          path: url,
          method: 'POST',
          headers: expect.objectContaining({
            accept: 'text/x-component',
          }),
        },
        context: {
          routerKind: 'App Router',
          routeType: 'action',
          renderSource: 'react-server-components-payload',
        },
      },
      count: 1,
    })
  }

  test.beforeAll(async () => {
    await next.patchFile(outputLogPath, '{}')
  })

  test('should catch server action error in listener callback in nodejs runtime', async ({
    browser,
  }) => {
    await openPage(browser, next, '/client/callback')
    await browser.locator('button').first().click()

    await validateErrorRecord({
      errorMessage: '[server-action]:callback',
      url: '/client/callback',
    })
  })

  test('should catch server action error in listener callback in edge runtime', async ({
    browser,
  }) => {
    await openPage(browser, next, '/client/callback/edge')
    await browser.locator('button').first().click()

    await validateErrorRecord({
      errorMessage: '[server-action]:callback:edge',
      url: '/client/callback/edge',
    })
  })

  test('should catch the server action form error in nodejs runtime', async ({ browser }) => {
    await openPage(browser, next, '/form-error')
    await browser.locator('button').first().click()

    await validateErrorRecord({
      errorMessage: '[server-action]:form',
      url: '/form-error',
    })
  })

  test('should catch the server action form error in edge runtime', async ({ browser }) => {
    await openPage(browser, next, '/form-error/edge')
    await browser.locator('button').first().click()

    await validateErrorRecord({
      errorMessage: '[server-action]:form:edge',
      url: '/form-error/edge',
    })
  })
})
