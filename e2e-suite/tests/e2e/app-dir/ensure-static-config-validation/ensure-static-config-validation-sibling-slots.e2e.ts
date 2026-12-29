// Ported from test/e2e/app-dir/ensure-static-config-validation/ensure-static-config-validation-sibling-slots.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerEnsureStaticSiblingSlotTests } from './ensure-static-config-validation.util.ts'

// Cannot prerender individual pages in deploy mode
test.describe('ensureStatic config validation', { skip: forceGate('!deploy') }, () => {
  registerEnsureStaticSiblingSlotTests(
    'test/e2e/app-dir/ensure-static-config-validation/ensure-static-config-validation-sibling-slots.test.ts'
  )
})
