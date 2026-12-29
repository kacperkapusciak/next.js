// Ported from test/e2e/app-dir/actions/app-action-modules.test.ts
// Sandbox: fresh webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { appActionSetup } from './app-action.util.ts'
import { registerActionModuleTests } from './app-action-modules.util.ts'

test.describe('app-dir action handling', { skip: forceGate('dev && webpack') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/actions/app-action-modules.test.ts',
    setup: appActionSetup,
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  registerActionModuleTests(next)
})
