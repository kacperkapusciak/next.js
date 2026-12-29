// Ported from test/e2e/app-dir/app/app-routing-history.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerAppDirLinkTests } from './app-basic.util.ts'

const source = 'test/e2e/app-dir/app/app-routing-history.test.ts'

test.describe('app dir - basic', { skip: forceGate('dev && webpack') }, () => {
  registerAppDirLinkTests(source, 'history')
})
