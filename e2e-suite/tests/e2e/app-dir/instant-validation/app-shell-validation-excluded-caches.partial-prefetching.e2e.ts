// Ported from test/e2e/app-dir/instant-validation/app-shell-validation-excluded-caches.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerAppShellExcludedCacheTests } from './app-shell-excluded-caches.util.ts'
import { runInstantValidationTests } from './harness.util.ts'

test.describe('instant validation', { skip: forceGate('!deploy') }, () => {
  runInstantValidationTests(
    {
      source:
        'test/e2e/app-dir/instant-validation/app-shell-validation-excluded-caches.partial-prefetching.test.ts',
      partialPrefetching: true,
    },
    (ctx) => {
      registerAppShellExcludedCacheTests(ctx, ctx.isNextDev ? 'invalid-short-stale-time' : 'all')
    }
  )
})
