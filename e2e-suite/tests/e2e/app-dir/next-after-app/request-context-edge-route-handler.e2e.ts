// Ported from test/e2e/app-dir/next-after-app/request-context-edge-route-handler.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerNextAfterRequestContextTests } from './next-after-app.util.ts'

// This suite patches fixture files and reads process-local runtime logs, which
// are unavailable after deployment.
test.describe('after() in edge runtime', { skip: forceGate('!deploy') }, () => {
  registerNextAfterRequestContextTests(
    'test/e2e/app-dir/next-after-app/request-context-edge-route-handler.test.ts',
    'edge',
    'route-handler'
  )
})
