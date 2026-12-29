// Ported from test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell.message-port.test.ts
import { registerPrefetchStaticShellTests } from './prefetch-static-shell.util.ts'

registerPrefetchStaticShellTests({
  source:
    'test/e2e/app-dir/segment-cache/prefetch-static-shell/prefetch-static-shell.message-port.test.ts',
  hostEnv: { __NEXT_SEQUENTIAL_TASK_SCHEDULING: 'unstable_message-port' },
})
