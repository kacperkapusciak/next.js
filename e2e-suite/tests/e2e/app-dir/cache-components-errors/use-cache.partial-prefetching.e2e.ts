// Ported from test/e2e/app-dir/cache-components-errors/use-cache.partial-prefetching.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCacheComponentsErrorsTests } from './shared.util.ts'
import { registerUseCacheTests } from './use-cache.util.ts'

const source = 'test/e2e/app-dir/cache-components-errors/use-cache.partial-prefetching.test.ts'

// These tests run local builds to inspect prerender error diagnostics.
test.describe('Cache Components Errors', { skip: forceGate('!deploy') }, () => {
  runCacheComponentsErrorsTests(
    (ctx) => {
      registerUseCacheTests(ctx, ['request-apis', 'cache-lifetimes'])
    },
    { source, prerenderVariant: 'standard', hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' } }
  )
})
