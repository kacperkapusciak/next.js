// Ported from test/e2e/app-dir/actions/app-action-form-state.test.ts
import { appActionSetup } from './app-action.util.ts'
import { registerFormStateTests } from './app-action-form-state.util.ts'

registerFormStateTests({
  source: 'test/e2e/app-dir/actions/app-action-form-state.test.ts',
  setup: { ...appActionSetup, dependencies: { nanoid: '4.0.1' } },
})
