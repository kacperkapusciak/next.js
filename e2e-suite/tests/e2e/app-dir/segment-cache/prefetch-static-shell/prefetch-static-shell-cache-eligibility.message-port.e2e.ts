// Ported from test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell-cache-eligibility.message-port.test.ts
import { registerCacheEligibilityTests } from './prefetch-static-shell-split.util.ts'

registerCacheEligibilityTests({
  source:
    'test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell-cache-eligibility.message-port.test.ts',
  hostEnv: { __NEXT_SEQUENTIAL_TASK_SCHEDULING: 'unstable_message-port' },
})
