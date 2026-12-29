// Ported from test/e2e/app-dir/css-order/css-order-initial-load-pages.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCssOrderInitialLoadTests } from './css-order-initial-load.util.ts'
import { CSS_ORDER_MODES } from './css-order.util.ts'

const [label, value] = CSS_ORDER_MODES[0]

// Other modes exercise both routers in one fixture.
test.describe(`css-order ${label}`, { skip: forceGate('dev && !turbopack') }, () => {
  runCssOrderInitialLoadTests(
    'test/e2e/app-dir/css-order/css-order-initial-load-pages.test.ts',
    value,
    'pages'
  )
})
