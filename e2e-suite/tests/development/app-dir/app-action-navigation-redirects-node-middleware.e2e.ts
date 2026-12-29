// Ported from test/development/app-dir/app-action-navigation-redirects-node-middleware.test.ts
import { registerAppActionNavigationRedirects } from './app-action-navigation-redirects.util.ts'

registerAppActionNavigationRedirects({
  source: 'test/development/app-dir/app-action-navigation-redirects-node-middleware.test.ts',
  hostEnv: { TEST_NODE_MIDDLEWARE: 'true' },
})
