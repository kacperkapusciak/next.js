// Ported from test/e2e/app-dir/actions/app-action-size-limit-multipart-errors-node-middleware.test.ts
import { nodeMiddlewareApp } from './app-action-variants.util.ts'
import { registerMultipartErrorTests } from './app-action-size-limit-multipart-errors.util.ts'

registerMultipartErrorTests(
  nodeMiddlewareApp(
    'test/e2e/app-dir/actions/app-action-size-limit-multipart-errors-node-middleware.test.ts'
  )
)
