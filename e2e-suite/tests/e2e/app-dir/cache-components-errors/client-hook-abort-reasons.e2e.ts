// Ported from test/e2e/app-dir/cache-components-errors/client-hook-abort-reasons.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerClientHookAbortReasonsTests } from './client-hook-abort-reasons.util.ts'

const source = 'test/e2e/app-dir/cache-components-errors/client-hook-abort-reasons.test.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe(
  'Cache Components Errors - Client Hook Abort Reasons',
  { skip: forceGate('!deploy') },
  () => {
    registerClientHookAbortReasonsTests(source, 'standard')
  }
)
