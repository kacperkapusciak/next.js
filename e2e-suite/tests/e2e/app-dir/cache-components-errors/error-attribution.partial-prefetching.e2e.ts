// Ported from test/e2e/app-dir/cache-components-errors/error-attribution.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCacheComponentsErrorsTests } from './shared.util.ts'
import { registerErrorAttributionTests } from './error-attribution.util.ts'

const source =
  'test/e2e/app-dir/cache-components-errors/error-attribution.partial-prefetching.test.ts'

// These tests run local builds to inspect prerender error diagnostics.
test.describe('Cache Components Errors', { skip: forceGate('!deploy') }, () => {
  runCacheComponentsErrorsTests(registerErrorAttributionTests, {
    source,
    prerenderVariant: 'standard',
    hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
  })
})
