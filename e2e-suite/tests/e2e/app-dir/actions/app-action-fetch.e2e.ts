// Ported from test/e2e/app-dir/actions/app-action-fetch.test.ts
import { appActionSetup } from './app-action.util.ts'
import { registerFetchActionTests } from './app-action-fetch.util.ts'

registerFetchActionTests({
  source: 'test/e2e/app-dir/actions/app-action-fetch.test.ts',
  setup: appActionSetup,
})
