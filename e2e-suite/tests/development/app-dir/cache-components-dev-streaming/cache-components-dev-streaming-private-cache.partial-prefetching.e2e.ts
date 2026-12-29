// Ported from test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-private-cache.partial-prefetching.test.ts
// Sandbox: fresh
import { registerStreamingPrivateCache } from './cache-components-dev-streaming-private-cache.util.ts'

registerStreamingPrivateCache({
  source:
    'test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming-private-cache.partial-prefetching.test.ts',
  hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
})
