// Ported from test/e2e/app-dir/next-after-app/index.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerNextAfterTests } from './next-after-app.util.ts'

// These assertions read process-local runtime logs, which are unavailable
// after deployment.
test.describe('after() in nodejs runtime', { skip: forceGate('!deploy') }, () => {
  registerNextAfterTests('test/e2e/app-dir/next-after-app/index.test.ts', 'nodejs')
})
