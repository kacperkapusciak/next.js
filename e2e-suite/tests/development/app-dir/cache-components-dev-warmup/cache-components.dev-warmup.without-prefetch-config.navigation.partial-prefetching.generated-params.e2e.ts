// Ported from test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.navigation.partial-prefetching.generated-params.test.ts
import { runDevWarmupTests } from './dev-warmup.util.ts'

runDevWarmupTests({
  source:
    'test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.navigation.partial-prefetching.generated-params.test.ts',
  hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
  hasRuntimePrefetch: false,
  isInitialLoad: false,
  testGroups: ['generated-params'],
})
