// Ported from test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.initial-load.generated-params.test.ts
import { runDevWarmupTests } from './dev-warmup.util.ts'

runDevWarmupTests({
  source:
    'test/development/app-dir/cache-components-dev-warmup/cache-components.dev-warmup.with-prefetch-config.initial-load.generated-params.test.ts',
  hasRuntimePrefetch: true,
  isInitialLoad: true,
  testGroups: ['generated-params'],
})
