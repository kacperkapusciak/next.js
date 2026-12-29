// Ported from test/e2e/app-dir/actions/app-action-runtime-node-middleware.test.ts
import { nodeMiddlewareApp } from './app-action-variants.util.ts'
import { registerRuntimeTests } from './app-action-runtime.util.ts'

registerRuntimeTests(
  nodeMiddlewareApp('test/e2e/app-dir/actions/app-action-runtime-node-middleware.test.ts')
)
