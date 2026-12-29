// Ported from test/e2e/app-dir/cache-components-errors/sync-dynamic-request.partial-prefetching.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCacheComponentsErrorsTests } from './shared.util.ts'
import { registerSyncDynamicRequestTests } from './sync-dynamic.util.ts'

const source =
  'test/e2e/app-dir/cache-components-errors/sync-dynamic-request.partial-prefetching.test.ts'

test.describe('Cache Components Errors', { skip: forceGate('dev && webpack') }, () => {
  runCacheComponentsErrorsTests(registerSyncDynamicRequestTests, {
    source,
    prerenderVariant: 'standard',
    hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
  })
})
