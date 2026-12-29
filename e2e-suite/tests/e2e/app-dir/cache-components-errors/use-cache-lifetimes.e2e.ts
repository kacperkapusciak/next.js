// Ported from test/e2e/app-dir/cache-components-errors/use-cache-lifetimes.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCacheComponentsErrorsTests } from './shared.util.ts'
import { registerUseCacheTests } from './use-cache.util.ts'

const source = 'test/e2e/app-dir/cache-components-errors/use-cache-lifetimes.test.ts'

// These tests run local builds to inspect prerender error diagnostics.
test.describe('Cache Components Errors', { skip: forceGate('!deploy') }, () => {
  runCacheComponentsErrorsTests(
    (ctx) => {
      registerUseCacheTests(ctx, ['cache-lifetimes'])
    },
    { source, prerenderVariant: 'standard' }
  )
})
