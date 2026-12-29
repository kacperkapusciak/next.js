// Ported from test/e2e/app-dir/logging/fetch-logging-edge.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { registerFetchLoggingTests } from './fetch-logging.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('app-dir - logging', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/logging/fetch-logging-edge.test.ts',
    setup: { skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('with verbose logging for edge runtime', () => {
    test.beforeAll(async () => {
      await next.patchFile(
        'app/layout.js',
        (content) => content! + `\nexport const runtime = 'edge'`
      )
      await next.call('start')
    })

    registerFetchLoggingTests({
      next,
      withFetchesLogging: true,
      withFullUrlFetches: true,
    })
  })

  test.describe('with default logging', () => {
    test.beforeAll(async () => {
      await next.call('stop')
      await next.call('deleteFile', 'next.config.js')
      await next.call('start')
    })

    registerFetchLoggingTests({
      next,
      withFetchesLogging: false,
    })
  })
})
