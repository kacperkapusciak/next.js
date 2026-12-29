// Ported from test/e2e/app-dir/css-order/css-order-basic-alternate-modes.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCssOrderTests } from './css-order-navigation.util.ts'
import { CSS_ORDER_MODES } from './css-order.util.ts'

const [label, value] = CSS_ORDER_MODES[1]

test.describe(`css-order ${label}`, { skip: forceGate('dev && webpack') }, () => {
  runCssOrderTests(
    'test/e2e/app-dir/css-order/css-order-basic-alternate-modes.test.ts',
    value,
    'basic'
  )
})
