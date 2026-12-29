// Ported from test/e2e/app-dir/actions/app-action-size-limit-invalid.test.ts
import { appActionSetup } from './app-action.util.ts'
import { registerSizeLimitInvalidTests } from './app-action-size-limit-invalid.util.ts'

registerSizeLimitInvalidTests({
  source: 'test/e2e/app-dir/actions/app-action-size-limit-invalid.test.ts',
  setup: appActionSetup,
})
