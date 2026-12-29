// Ported from test/e2e/app-dir/adapter-on-miss/adapter-on-miss.partial-prefetching.test.ts
import { registerAdapterOnMissTests } from './adapter-on-miss.util.ts'

registerAdapterOnMissTests({
  source: 'test/e2e/app-dir/adapter-on-miss/adapter-on-miss.partial-prefetching.test.ts',
  hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
})
