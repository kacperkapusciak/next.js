// Ported from test/development/app-dir/route-interception-dynamic.test.ts
import { runDynamicRouteInterception } from './route-interception-dynamic.util.ts'

runDynamicRouteInterception({
  source: 'test/development/app-dir/route-interception-dynamic.test.ts',
  trailingSlash: false,
})
