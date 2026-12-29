// Ported from test/e2e/app-dir/ensure-static-config-validation/ensure-static-config-validation-navigation-and-disabled.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerEnsureStaticNestingTests } from './ensure-static-config-validation.util.ts'

// Cannot prerender individual pages in deploy mode
test.describe('ensureStatic config validation', { skip: forceGate('!deploy') }, () => {
  registerEnsureStaticNestingTests(
    'test/e2e/app-dir/ensure-static-config-validation/ensure-static-config-validation-navigation-and-disabled.test.ts',
    ['navigation', false]
  )
})
