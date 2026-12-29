// Ported from test/e2e/app-dir/resume-data-cache/resume-data-cache.partial-prefetching.test.ts
// Sandbox: fresh
import { registerResumeDataCacheTests } from './resume-data-cache.util.ts'

registerResumeDataCacheTests({
  source: 'test/e2e/app-dir/resume-data-cache/resume-data-cache.partial-prefetching.test.ts',
  hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
})
