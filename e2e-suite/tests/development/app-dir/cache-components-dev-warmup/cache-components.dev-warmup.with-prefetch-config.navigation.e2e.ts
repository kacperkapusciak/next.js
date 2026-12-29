// Ported from test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.navigation.test.ts
import { runDevWarmupTests } from './dev-warmup.util.ts'

runDevWarmupTests({
  source:
    'test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.navigation.test.ts',
  hasRuntimePrefetch: true,
  isInitialLoad: false,
  testGroups: ['cache-reads'],
})
