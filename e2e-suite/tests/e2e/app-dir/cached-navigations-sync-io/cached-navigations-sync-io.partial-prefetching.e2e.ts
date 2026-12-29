// Ported from test/e2e/app-dir/cached-navigations-sync-io/cached-navigations-sync-io.partial-prefetching.test.ts
import { registerCachedNavigationsSyncIoTests } from './cached-navigations-sync-io.util.ts'

registerCachedNavigationsSyncIoTests({
  source:
    'test/e2e/app-dir/cached-navigations-sync-io/cached-navigations-sync-io.partial-prefetching.test.ts',
  hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
})
