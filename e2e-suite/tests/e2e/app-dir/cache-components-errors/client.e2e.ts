// Ported from test/e2e/app-dir/cache-components-errors/client.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerClientComponentsTests } from './client.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('Cache Components Errors - Client Components', { skip: forceGate('!deploy') }, () => {
  registerClientComponentsTests('test/e2e/app-dir/cache-components-errors/client.test.ts')
})
