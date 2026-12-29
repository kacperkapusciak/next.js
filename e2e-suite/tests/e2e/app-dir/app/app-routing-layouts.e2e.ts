// Ported from test/e2e/app-dir/app/app-routing-layouts.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerAppDirLayoutTests } from './app-basic.util.ts'

const source = 'test/e2e/app-dir/app/app-routing-layouts.test.ts'

test.describe('app dir - basic', { skip: forceGate('dev && webpack') }, () => {
  registerAppDirLayoutTests(source)
})
