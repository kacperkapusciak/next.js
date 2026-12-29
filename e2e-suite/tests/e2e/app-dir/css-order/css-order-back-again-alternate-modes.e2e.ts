// Ported from test/e2e/app-dir/css-order/css-order-back-again-alternate-modes.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCssOrderBackAgainTests } from './css-order-back-again.util.ts'
import { BACK_AGAIN_MODES } from './css-order.util.ts'

const [label, value] = BACK_AGAIN_MODES[1]

// TODO(deploy-test-completion): No deploy-specific incompatibility is
// documented.
test.describe(`css-order ${label}`, { skip: forceGate('!deploy') }, () => {
  runCssOrderBackAgainTests(
    'test/e2e/app-dir/css-order/css-order-back-again-alternate-modes.test.ts',
    value
  )
})
