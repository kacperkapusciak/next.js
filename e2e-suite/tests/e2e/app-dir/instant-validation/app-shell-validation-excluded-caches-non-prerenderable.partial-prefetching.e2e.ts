// Ported from test/e2e/app-dir/instant-validation/app-shell-validation-excluded-caches-non-prerenderable.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerAppShellExcludedCacheTests } from './app-shell-excluded-caches.util.ts'
import { runInstantValidationTests } from './harness.util.ts'

// The production entry shares one compile across all three cache groups.
test.describe('instant validation', { skip: forceGate('dev && !deploy') }, () => {
  runInstantValidationTests(
    {
      source:
        'test/e2e/app-dir/instant-validation/app-shell-validation-excluded-caches-non-prerenderable.partial-prefetching.test.ts',
      partialPrefetching: true,
    },
    (ctx) => {
      registerAppShellExcludedCacheTests(ctx, 'non-prerenderable')
    }
  )
})
