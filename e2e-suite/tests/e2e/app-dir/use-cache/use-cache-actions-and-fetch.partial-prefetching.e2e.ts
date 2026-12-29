// Ported from test/e2e/app-dir/use-cache/use-cache-actions-and-fetch.partial-prefetching.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerUseCacheTests } from './use-cache.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('use-cache', { skip: forceGate('!deploy') }, () => {
  registerUseCacheTests({
    source: 'test/e2e/app-dir/use-cache/use-cache-actions-and-fetch.partial-prefetching.test.ts',
    group: 'server-actions-and-fetch',
    hostEnv: { __NEXT_CACHE_COMPONENTS: 'true', __NEXT_PARTIAL_PREFETCHING: 'true' },
  })
})
