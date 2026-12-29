// Ported from test/e2e/app-dir/actions/app-action-node-middleware.test.ts
// Sandbox: fresh
import { nodeMiddlewareApp } from './app-action-variants.util.ts'
import { registerAppActionTests } from './app-action-main.util.ts'

registerAppActionTests(
  nodeMiddlewareApp('test/e2e/app-dir/actions/app-action-node-middleware.test.ts')
)
