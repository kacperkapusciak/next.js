// Ported from test/e2e/app-dir/logging/fetch-logging-short-urls.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { registerFetchLoggingTests } from './fetch-logging.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('app-dir - logging', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/logging/fetch-logging-short-urls.test.ts',
    setup: { skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('with fetches default logging', () => {
    test.beforeAll(async () => {
      await next.patchFile('next.config.js', (content) =>
        content!.replace('fullUrl: true', 'fullUrl: false')
      )
      await next.call('start')
    })

    registerFetchLoggingTests({
      next,
      withFetchesLogging: true,
    })
  })
})
