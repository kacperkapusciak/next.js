// Ported from test/e2e/app-dir/css-order/css-order-side-effects.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCssOrderSideEffectsTests } from './css-order-side-effects.util.ts'
import { CSS_ORDER_MODES } from './css-order.util.ts'

const [label, value] = CSS_ORDER_MODES[0]

// The fixture creates dummy packages locally; they are unavailable to deployment builds.
test.describe(`css-order sideEffects ${label}`, { skip: forceGate('!deploy') }, () => {
  runCssOrderSideEffectsTests('test/e2e/app-dir/css-order/css-order-side-effects.test.ts', value)
})
