// Ported from test/development/app-dir/route-interception-dynamic-trailing-slash.test.ts
import { runDynamicRouteInterception } from './route-interception-dynamic.util.ts'

runDynamicRouteInterception({
  source: 'test/development/app-dir/route-interception-dynamic-trailing-slash.test.ts',
  trailingSlash: true,
})
