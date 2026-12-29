// Ported from test/e2e/middleware-rewrites/test/navigation.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerMiddlewareRewriteTests } from './middleware-rewrite.util.ts'

// Production and deploy run both groups in a single fixture.
test.describe('Middleware Rewrite', { skip: forceGate('dev') }, () => {
  registerMiddlewareRewriteTests(
    'test/e2e/middleware-rewrites/test/navigation.test.ts',
    'navigation'
  )
})
