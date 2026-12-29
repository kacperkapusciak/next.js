// Ported from test/e2e/app-dir/actions/app-action-form-state-node-middleware.test.ts
import { registerFormStateTests } from './app-action-form-state.util.ts'
import { nodeMiddlewareApp } from './app-action-variants.util.ts'

const app = nodeMiddlewareApp(
  'test/e2e/app-dir/actions/app-action-form-state-node-middleware.test.ts'
)

registerFormStateTests({
  ...app,
  setup: { ...app.setup, dependencies: { nanoid: '4.0.1' } },
})
