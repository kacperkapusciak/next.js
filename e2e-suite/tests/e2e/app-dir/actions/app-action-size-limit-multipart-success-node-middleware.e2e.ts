// Ported from test/e2e/app-dir/actions/app-action-size-limit-multipart-success-node-middleware.test.ts
import { nodeMiddlewareApp } from './app-action-variants.util.ts'
import { registerMultipartSuccessTests } from './app-action-size-limit-multipart-success.util.ts'

registerMultipartSuccessTests(
  nodeMiddlewareApp(
    'test/e2e/app-dir/actions/app-action-size-limit-multipart-success-node-middleware.test.ts'
  )
)
