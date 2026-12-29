// Ported from test/e2e/app-dir/app-css/index.test.ts
// Sandbox: fresh webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerAppCssTests } from './app-css.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely mutates files in the isolated local fixture after setup.
test.describe('app dir - css', { skip: forceGate('!deploy') }, () => {
  registerAppCssTests('test/e2e/app-dir/app-css/index.test.ts')
})
