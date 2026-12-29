// Ported from test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming.partial-prefetching.test.ts
// Sandbox: fresh
import { registerStreaming } from './cache-components-dev-streaming-body.util.ts'

registerStreaming({
  source:
    'test/development/app-dir/cache-components-dev-streaming/cache-components-dev-streaming.partial-prefetching.test.ts',
  hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
})
