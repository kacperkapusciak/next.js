// Ported from test/e2e/app-dir/actions/app-action.test.ts
// Sandbox: fresh
import { appActionSetup } from './app-action.util.ts'
import { registerAppActionTests } from './app-action-main.util.ts'

registerAppActionTests({
  source: 'test/e2e/app-dir/actions/app-action.test.ts',
  setup: appActionSetup,
})
