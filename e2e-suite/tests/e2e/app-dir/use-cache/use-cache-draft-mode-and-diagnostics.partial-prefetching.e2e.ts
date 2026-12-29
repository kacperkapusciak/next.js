// Ported from test/e2e/app-dir/use-cache/use-cache-draft-mode-and-diagnostics.partial-prefetching.test.ts
// Sandbox: fresh webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerUseCacheTests } from './use-cache.util.ts'

test.describe('use-cache', { skip: forceGate('dev && webpack') }, () => {
  registerUseCacheTests({
    source:
      'test/e2e/app-dir/use-cache/use-cache-draft-mode-and-diagnostics.partial-prefetching.test.ts',
    group: 'draft-mode-and-diagnostics',
    hostEnv: { __NEXT_CACHE_COMPONENTS: 'true', __NEXT_PARTIAL_PREFETCHING: 'true' },
  })
})
