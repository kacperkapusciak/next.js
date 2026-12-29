// Ported from test/e2e/app-dir/instant-validation/parallel-slots-conditional.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runParallelSlotTests } from './parallel-slots.util.ts'

// The production entry shares one compile across all parallel slot cases.
test.describe(
  'instant validation - parallel slot configs',
  { skip: forceGate('dev && !deploy') },
  () => {
    runParallelSlotTests(
      'test/e2e/app-dir/instant-validation/parallel-slots-conditional.test.ts',
      'conditional'
    )
  }
)
