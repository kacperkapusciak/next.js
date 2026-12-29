// Ported from test/e2e/app-dir/cache-components-errors/use-cache.debug-prerender.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCacheComponentsErrorsTests } from './shared.util.ts'
import { registerUseCacheTests } from './use-cache.util.ts'

const source =
  'test/e2e/app-dir/cache-components-errors/use-cache.debug-prerender.partial-prefetching.test.ts'

// This suite covers build diagnostics with --debug-prerender.
test.describe('Cache Components Errors', { skip: forceGate('start') }, () => {
  runCacheComponentsErrorsTests(
    (ctx) => {
      registerUseCacheTests(ctx, ['request-apis', 'cache-lifetimes'])
    },
    { source, prerenderVariant: 'debug', hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' } }
  )
})
