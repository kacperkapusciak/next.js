// Ported from test/development/app-dir/cache-components-dev-errors/cache-components-dev-errors.partial-prefetching.test.ts
import { registerCacheComponentsDevErrors } from './cache-components-dev-errors.util.ts'

registerCacheComponentsDevErrors({
  source:
    'test/development/app-dir/cache-components-dev-errors/cache-components-dev-errors.partial-prefetching.test.ts',
  hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
})
