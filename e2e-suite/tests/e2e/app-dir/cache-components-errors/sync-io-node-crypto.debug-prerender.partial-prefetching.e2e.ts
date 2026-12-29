// Ported from test/e2e/app-dir/cache-components-errors/sync-io-node-crypto.debug-prerender.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCacheComponentsErrorsTests } from './shared.util.ts'
import { registerSyncIoNodeCryptoTests } from './sync-io-node-crypto.util.ts'

const source =
  'test/e2e/app-dir/cache-components-errors/sync-io-node-crypto.debug-prerender.partial-prefetching.test.ts'

// These tests inspect diagnostics from a local production debug build.
test.describe('Cache Components Errors', { skip: forceGate('start') }, () => {
  runCacheComponentsErrorsTests(registerSyncIoNodeCryptoTests, {
    source,
    prerenderVariant: 'debug',
    hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
  })
})
