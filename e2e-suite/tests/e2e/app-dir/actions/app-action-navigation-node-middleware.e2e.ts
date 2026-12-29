// Ported from test/e2e/app-dir/actions/app-action-navigation-node-middleware.test.ts
import { nodeMiddlewareApp } from './app-action-variants.util.ts'
import { registerNavigationTests } from './app-action-navigation.util.ts'

registerNavigationTests(
  nodeMiddlewareApp('test/e2e/app-dir/actions/app-action-navigation-node-middleware.test.ts')
)
