// Ported from test/e2e/app-dir/cache-components-errors/sync-io-time-and-random.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCacheComponentsErrorsTests } from './shared.util.ts'
import { registerSyncIoTimeAndRandomTests } from './sync-io-time-and-random.util.ts'

const source =
  'test/e2e/app-dir/cache-components-errors/sync-io-time-and-random.partial-prefetching.test.ts'

// These tests run local builds to inspect prerender error diagnostics.
test.describe('Cache Components Errors', { skip: forceGate('!deploy') }, () => {
  runCacheComponentsErrorsTests(registerSyncIoTimeAndRandomTests, {
    source,
    hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
  })
})
