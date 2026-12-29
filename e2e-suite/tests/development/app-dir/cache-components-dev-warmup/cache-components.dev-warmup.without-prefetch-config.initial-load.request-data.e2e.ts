// Ported from test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.initial-load.request-data.test.ts
import { runDevWarmupTests } from './dev-warmup.util.ts'

runDevWarmupTests({
  source:
    'test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.initial-load.request-data.test.ts',
  hasRuntimePrefetch: false,
  isInitialLoad: true,
  testGroups: ['request-apis', 'partial-params'],
})
