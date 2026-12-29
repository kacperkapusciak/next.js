// Ported from test/e2e/app-dir/actions/app-action-size-limit-invalid-node-middleware.test.ts
import { nodeMiddlewareApp } from './app-action-variants.util.ts'
import { registerSizeLimitInvalidTests } from './app-action-size-limit-invalid.util.ts'

registerSizeLimitInvalidTests(
  nodeMiddlewareApp(
    'test/e2e/app-dir/actions/app-action-size-limit-invalid-node-middleware.test.ts'
  )
)
