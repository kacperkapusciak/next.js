// Ported from test/e2e/app-dir/instant-validation/parallel-slots.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runParallelSlotTests } from './parallel-slots.util.ts'

test.describe('instant validation - parallel slot configs', { skip: forceGate('!deploy') }, () => {
  runParallelSlotTests('test/e2e/app-dir/instant-validation/parallel-slots.test.ts', 'config')
})
