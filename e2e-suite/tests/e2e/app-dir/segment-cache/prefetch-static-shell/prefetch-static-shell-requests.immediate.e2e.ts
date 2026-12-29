// Ported from test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell-requests.immediate.test.ts
import { registerRequestTests } from './prefetch-static-shell-split.util.ts'

registerRequestTests({
  source:
    'test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell-requests.immediate.test.ts',
  hostEnv: { __NEXT_SEQUENTIAL_TASK_SCHEDULING: 'unstable_immediate' },
})
