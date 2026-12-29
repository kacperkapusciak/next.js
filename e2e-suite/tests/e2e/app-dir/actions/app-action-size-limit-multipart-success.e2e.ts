// Ported from test/e2e/app-dir/actions/app-action-size-limit-multipart-success.test.ts
import { appActionSetup } from './app-action.util.ts'
import { registerMultipartSuccessTests } from './app-action-size-limit-multipart-success.util.ts'

registerMultipartSuccessTests({
  source: 'test/e2e/app-dir/actions/app-action-size-limit-multipart-success.test.ts',
  setup: appActionSetup,
})
