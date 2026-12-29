// Ported from test/e2e/app-dir/cache-components-errors/client-hook-abort-reasons.debug-prerender.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerClientHookAbortReasonsTests } from './client-hook-abort-reasons.util.ts'

const source =
  'test/e2e/app-dir/cache-components-errors/client-hook-abort-reasons.debug-prerender.test.ts'

// This suite covers build diagnostics with --debug-prerender.
test.describe(
  'Cache Components Errors - Client Hook Abort Reasons',
  { skip: forceGate('start') },
  () => {
    registerClientHookAbortReasonsTests(source, 'debug')
  }
)
