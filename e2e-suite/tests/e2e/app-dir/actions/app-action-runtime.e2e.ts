// Ported from test/e2e/app-dir/actions/app-action-runtime.test.ts
import { appActionSetup } from './app-action.util.ts'
import { registerRuntimeTests } from './app-action-runtime.util.ts'

registerRuntimeTests({
  source: 'test/e2e/app-dir/actions/app-action-runtime.test.ts',
  setup: appActionSetup,
})
