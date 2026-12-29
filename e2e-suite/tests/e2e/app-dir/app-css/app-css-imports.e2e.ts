// Ported from test/e2e/app-dir/app-css/app-css-imports.test.ts
// Sandbox: fresh webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerAppCssTests } from './app-css.util.ts'

test.describe('app dir - css', { skip: forceGate('dev && webpack') }, () => {
  registerAppCssTests('test/e2e/app-dir/app-css/app-css-imports.test.ts', 'imports')
})
