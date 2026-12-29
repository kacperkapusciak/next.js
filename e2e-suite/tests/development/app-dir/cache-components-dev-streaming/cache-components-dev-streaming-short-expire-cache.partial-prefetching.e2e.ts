// Ported from test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-short-expire-cache.partial-prefetching.test.ts
// Sandbox: fresh
import { registerStreamingShortExpireCache } from './cache-components-dev-streaming-short-expire-cache.util.ts'

registerStreamingShortExpireCache({
  source:
    'test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-short-expire-cache.partial-prefetching.test.ts',
  hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
})
