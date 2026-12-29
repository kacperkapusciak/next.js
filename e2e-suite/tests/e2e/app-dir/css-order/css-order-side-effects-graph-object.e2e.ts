// Ported from test/e2e/app-dir/css-order/css-order-side-effects-graph-object.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCssOrderSideEffectsTests } from './css-order-side-effects.util.ts'
import { TURBO_MODES } from './css-order.util.ts'

const [label, value] = TURBO_MODES[2]

// The fixture creates dummy packages locally; they are unavailable to deployment builds.
// Object-form graph CSS chunking is only supported by Turbopack.
test.describe(`css-order sideEffects ${label}`, { skip: forceGate('turbopack && !deploy') }, () => {
  runCssOrderSideEffectsTests(
    'test/e2e/app-dir/css-order/css-order-side-effects-graph-object.test.ts',
    value
  )
})
