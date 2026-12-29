// Ported from test/e2e/app-dir/css-order/css-order-initial-load.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { runCssOrderInitialLoadTests } from './css-order-initial-load.util.ts'
import { CSS_ORDER_MODES } from './css-order.util.ts'

const [label, value] = CSS_ORDER_MODES[0]

// TODO(deploy-test-completion): No deploy-specific incompatibility is
// documented.
test.describe(`css-order ${label}`, { skip: forceGate('!deploy') }, () => {
  runCssOrderInitialLoadTests(
    'test/e2e/app-dir/css-order/css-order-initial-load.test.ts',
    value,
    isNextDev && !isTurbopack ? 'app' : undefined
  )
})
