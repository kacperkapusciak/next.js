// Ported from test/e2e/app-dir/cache-components-errors/use-cache-diagnostics.debug-prerender.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCacheComponentsErrorsTests } from './shared.util.ts'
import { registerUseCacheTests } from './use-cache.util.ts'
import { registerUseCachePrivateTests } from './use-cache-private.util.ts'

const source =
  'test/e2e/app-dir/cache-components-errors/use-cache-diagnostics.debug-prerender.test.ts'

// This suite covers build diagnostics with --debug-prerender.
test.describe('Cache Components Errors', { skip: forceGate('start') }, () => {
  runCacheComponentsErrorsTests(
    (ctx) => {
      registerUseCacheTests(ctx, ['runtime-diagnostics'])
      registerUseCachePrivateTests(ctx)
    },
    { source, prerenderVariant: 'debug' }
  )
})
