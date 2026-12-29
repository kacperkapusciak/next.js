// Ported from test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.initial-load.cache-variants.test.ts
import { runDevWarmupTests } from './dev-warmup.util.ts'

runDevWarmupTests({
  source:
    'test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.without-prefetch-config.initial-load.cache-variants.test.ts',
  hasRuntimePrefetch: false,
  isInitialLoad: true,
  testGroups: ['private-cache', 'cache-lifetimes'],
})
