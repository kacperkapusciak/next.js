// Ported from test/e2e/app-dir/cache-components-errors/use-cache-diagnostics.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCacheComponentsErrorsTests } from './shared.util.ts'
import { registerUseCacheTests } from './use-cache.util.ts'
import { registerUseCachePrivateTests } from './use-cache-private.util.ts'

const source =
  'test/e2e/app-dir/cache-components-errors/use-cache-diagnostics.partial-prefetching.test.ts'

// These tests run local builds to inspect prerender error diagnostics.
test.describe('Cache Components Errors', { skip: forceGate('!deploy') }, () => {
  runCacheComponentsErrorsTests(
    (ctx) => {
      registerUseCacheTests(ctx, ['runtime-diagnostics', 'ignore-listed'])
      registerUseCachePrivateTests(ctx)
    },
    { source, prerenderVariant: 'standard', hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' } }
  )
})
