// Ported from test/development/app-dir/app-action-errors/app-action-errors-node-middleware.test.ts
import { registerAppActionErrors } from './app-action-errors.util.ts'

registerAppActionErrors({
  source: 'test/development/app-dir/app-action-errors/app-action-errors-node-middleware.test.ts',
  hostEnv: { TEST_NODE_MIDDLEWARE: 'true' },
})
