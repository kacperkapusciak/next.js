// Ported from test/e2e/dynamic-routing-middleware/dynamic-routing-middleware.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../support/gate.ts'
import { isNextDev } from '../../../support/next-app.ts'
import { runTests } from '../dynamic-routing/dynamic-routing.util.ts'
import { setupDynamicRoutingMiddleware } from './setup-dynamic-routing-middleware.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely mutates files in the isolated local fixture after setup.
test.describe('Dynamic Routing with Middleware', { skip: forceGate('!deploy') }, () => {
  const context = setupDynamicRoutingMiddleware(
    'test/e2e/dynamic-routing-middleware/dynamic-routing-middleware.test.ts'
  )
  runTests(context, isNextDev ? 'navigation' : undefined)
})
