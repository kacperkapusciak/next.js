// Ported from test/development/app-dir/cache-components-tasks/cache-components-tasks.partial-prefetching.message-port.test.ts
import { registerCacheComponentsTasks } from './cache-components-tasks.util.ts'

registerCacheComponentsTasks({
  source:
    'test/development/app-dir/cache-components-tasks/cache-components-tasks.partial-prefetching.message-port.test.ts',
  hostEnv: {
    __NEXT_PARTIAL_PREFETCHING: 'true',
    __NEXT_SEQUENTIAL_TASK_SCHEDULING: 'unstable_message-port',
  },
})
