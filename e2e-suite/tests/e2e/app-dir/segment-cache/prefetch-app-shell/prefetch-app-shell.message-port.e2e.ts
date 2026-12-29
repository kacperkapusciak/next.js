// Ported from test/e2e/app-dir/segment-cache/prefetch-app-shell/prefetch-app-shell.message-port.test.ts
import { registerPrefetchAppShellTests } from './prefetch-app-shell.util.ts'

registerPrefetchAppShellTests({
  source:
    'test/e2e/app-dir/segment-cache/prefetch-app-shell/prefetch-app-shell.message-port.test.ts',
  hostEnv: { __NEXT_SEQUENTIAL_TASK_SCHEDULING: 'unstable_message-port' },
})
