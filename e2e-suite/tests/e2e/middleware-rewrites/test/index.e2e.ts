// Ported from test/e2e/middleware-rewrites/test/index.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { isNextDev } from '../../../../support/next-app.ts'
import { registerMiddlewareRewriteTests } from './middleware-rewrite.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// FIXME: Fails to deploy
test.describe('Middleware Rewrite', { skip: forceGate('!deploy || !adapter') }, () => {
  registerMiddlewareRewriteTests(
    'test/e2e/middleware-rewrites/test/index.test.ts',
    isNextDev ? 'rewrites' : 'all'
  )
})
