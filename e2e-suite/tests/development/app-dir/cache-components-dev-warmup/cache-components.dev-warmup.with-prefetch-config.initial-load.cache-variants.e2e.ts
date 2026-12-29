// Ported from test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.initial-load.cache-variants.test.ts
import { runDevWarmupTests } from './dev-warmup.util.ts'

runDevWarmupTests({
  source:
    'test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.initial-load.cache-variants.test.ts',
  hasRuntimePrefetch: true,
  isInitialLoad: true,
  testGroups: ['private-cache', 'cache-lifetimes'],
})
