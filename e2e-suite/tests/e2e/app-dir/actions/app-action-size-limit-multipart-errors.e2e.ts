// Ported from test/e2e/app-dir/actions/app-action-size-limit-multipart-errors.test.ts
import { appActionSetup } from './app-action.util.ts'
import { registerMultipartErrorTests } from './app-action-size-limit-multipart-errors.util.ts'

registerMultipartErrorTests({
  source: 'test/e2e/app-dir/actions/app-action-size-limit-multipart-errors.test.ts',
  setup: appActionSetup,
})
