// Ported from test/e2e/app-dir/instant-validation/app-shell-ensure-static-navigation.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runInstantValidationTests } from './harness.util.ts'
import { registerAppShellEnsureStaticTests } from './app-shell-ensure-static.util.ts'

// The production entry shares one compile across all ensureStatic groups.
test.describe('instant validation', { skip: forceGate('dev && !deploy') }, () => {
  runInstantValidationTests(
    {
      source:
        'test/e2e/app-dir/instant-validation/app-shell-ensure-static-navigation.partial-prefetching.test.ts',
      partialPrefetching: true,
    },
    (ctx) => {
      registerAppShellEnsureStaticTests(ctx, 'navigation')
    }
  )
})
