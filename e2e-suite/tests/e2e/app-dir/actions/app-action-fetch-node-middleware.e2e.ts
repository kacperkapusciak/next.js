// Ported from test/e2e/app-dir/actions/app-action-fetch-node-middleware.test.ts
import { nodeMiddlewareApp } from './app-action-variants.util.ts'
import { registerFetchActionTests } from './app-action-fetch.util.ts'

registerFetchActionTests(
  nodeMiddlewareApp('test/e2e/app-dir/actions/app-action-fetch-node-middleware.test.ts')
)
