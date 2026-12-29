// Ported from test/e2e/app-dir/next-after-app/edge-interrupted.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerInterruptedRenderTests, setupNextAfterTests } from './next-after-app.util.ts'

// Other modes share the fixture in edge.e2e.ts.
test.describe('after() in edge runtime', { skip: forceGate('dev && webpack') }, () => {
  registerInterruptedRenderTests(
    setupNextAfterTests('test/e2e/app-dir/next-after-app/edge-interrupted.test.ts', 'edge')
  )
})
