// Ported from test/e2e/app-dir/instant-validation/suspense-boundaries.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runInstantValidationTests } from './harness.util.ts'
import { registerSuspenseBoundariesTests } from './suspense-boundaries.util.ts'

test.describe('instant validation', { skip: forceGate('!deploy') }, () => {
  runInstantValidationTests(
    { source: 'test/e2e/app-dir/instant-validation/suspense-boundaries.test.ts' },
    (ctx) => {
      registerSuspenseBoundariesTests(ctx)
    }
  )
})
