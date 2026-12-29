// Ported from test/e2e/app-dir/instant-validation/suspense-boundaries-loading.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runInstantValidationTests } from './harness.util.ts'
import { registerSuspenseBoundariesLoadingTests } from './suspense-boundaries.util.ts'

// The production entry shares one compile for all fallback cases.
test.describe('instant validation', { skip: forceGate('dev && !deploy') }, () => {
  runInstantValidationTests(
    { source: 'test/e2e/app-dir/instant-validation/suspense-boundaries-loading.test.ts' },
    (ctx) => {
      registerSuspenseBoundariesLoadingTests(ctx)
    }
  )
})
