// Ported from test/e2e/app-dir/actions/app-action-navigation.test.ts
import { appActionSetup } from './app-action.util.ts'
import { registerNavigationTests } from './app-action-navigation.util.ts'

registerNavigationTests({
  source: 'test/e2e/app-dir/actions/app-action-navigation.test.ts',
  setup: appActionSetup,
})
