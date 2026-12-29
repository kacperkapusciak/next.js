// Ported from test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-prefetch.partial-prefetching.test.ts
import { registerStreamingPrefetch } from './cache-components-dev-streaming-prefetch.util.ts'

registerStreamingPrefetch({
  source:
    'test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-prefetch.partial-prefetching.test.ts',
  hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
})
