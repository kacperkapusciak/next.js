// Ported from test/e2e/app-dir/css-order/css-order-initial-load-graph-object.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCssOrderInitialLoadTests } from './css-order-initial-load.util.ts'
import { TURBO_MODES } from './css-order.util.ts'

const [label, value] = TURBO_MODES[2]

// TODO(deploy-test-completion): No deploy-specific incompatibility is
// documented.
// Object-form graph CSS chunking is only supported by Turbopack.
test.describe(`css-order ${label}`, { skip: forceGate('turbopack && !deploy') }, () => {
  runCssOrderInitialLoadTests(
    'test/e2e/app-dir/css-order/css-order-initial-load-graph-object.test.ts',
    value
  )
})
