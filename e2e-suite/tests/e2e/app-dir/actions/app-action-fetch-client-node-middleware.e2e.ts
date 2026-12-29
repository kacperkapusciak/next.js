// Ported from test/e2e/app-dir/actions/app-action-fetch-client-node-middleware.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { nodeMiddlewareApp } from './app-action-variants.util.ts'
import { registerClientFetchTests } from './app-action-fetch-client.util.ts'

test.describe('app-dir action handling', { skip: forceGate('dev && webpack') }, () => {
  const next = createNextApp(
    nodeMiddlewareApp('test/e2e/app-dir/actions/app-action-fetch-client-node-middleware.test.ts')
  )
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('fetch actions', () => {
    registerClientFetchTests(next)
  })
})
