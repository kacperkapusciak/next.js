// Ported from test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell-cache-eligibility.immediate.test.ts
import { registerCacheEligibilityTests } from './prefetch-static-shell-split.util.ts'

registerCacheEligibilityTests({
  source:
    'test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell-cache-eligibility.immediate.test.ts',
  hostEnv: { __NEXT_SEQUENTIAL_TASK_SCHEDULING: 'unstable_immediate' },
})
