// Ported from test/e2e/app-dir/ensure-static-navigation-runtime/ensure-static-navigation-runtime.partial-prefetching.test.ts
// Sandbox: fresh
import { registerEnsureStaticNavigationRuntimeTests } from './ensure-static-navigation-runtime.util.ts'

registerEnsureStaticNavigationRuntimeTests({
  source:
    'test/e2e/app-dir/ensure-static-navigation-runtime/ensure-static-navigation-runtime.partial-prefetching.test.ts',
  hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
})
