// Ported from test/development/app-dir/cache-components-tasks/cache-components-tasks.partial-prefetching.test.ts
import { registerCacheComponentsTasks } from './cache-components-tasks.util.ts'

registerCacheComponentsTasks({
  source:
    'test/development/app-dir/cache-components-tasks/cache-components-tasks.partial-prefetching.test.ts',
  hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
})
