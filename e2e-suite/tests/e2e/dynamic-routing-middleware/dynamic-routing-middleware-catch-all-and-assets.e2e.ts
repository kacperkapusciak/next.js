// Ported from test/e2e/dynamic-routing-middleware/dynamic-routing-middleware-catch-all-and-assets.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../support/gate.ts'
import { runTests } from '../dynamic-routing/dynamic-routing.util.ts'
import { setupDynamicRoutingMiddleware } from './setup-dynamic-routing-middleware.util.ts'

// Production runs both groups against one build in the original suite.
test.describe('Dynamic Routing with Middleware', { skip: forceGate('dev') }, () => {
  const context = setupDynamicRoutingMiddleware(
    'test/e2e/dynamic-routing-middleware/dynamic-routing-middleware-catch-all-and-assets.test.ts'
  )
  runTests(context, 'catch-all-and-assets')
})
